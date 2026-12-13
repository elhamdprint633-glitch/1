use crate::db::{DbError, DbResult, DbState, SCHEMA_VERSION};
use argon2::{Argon2, PasswordHash, PasswordHasher, PasswordVerifier};
use argon2::password_hash::{rand_core::OsRng, SaltString};
use chrono::Utc;
use rusqlite::{params, OptionalExtension, Transaction};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_opener::OpenerExt;
use uuid::Uuid;

fn now() -> String { Utc::now().to_rfc3339() }
fn map_error(error: DbError) -> String { error.to_string() }
fn lock<'a>(state: &'a State<'_, DbState>) -> Result<std::sync::MutexGuard<'a, rusqlite::Connection>, String> { state.connection.lock().map_err(|_| "تعذر الوصول إلى قاعدة البيانات".to_string()) }
fn audit(tx: &Transaction<'_>, action: &str, entity_type: &str, entity_id: Option<&str>, description: &str, user: &str) -> DbResult<()> {
    tx.execute("INSERT INTO audit_log(id,action,entity_type,entity_id,description,user_name,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7)", params![Uuid::new_v4().to_string(), action, entity_type, entity_id, description, user, now()])?;
    Ok(())
}

#[derive(Serialize)]
pub struct HealthReport { pub ok: bool, pub integrity: String, pub schema_version: i64, pub database_path: String, pub journal_mode: String }

#[tauri::command]
pub fn get_state(state: State<'_, DbState>) -> Result<Option<String>, String> {
    let connection = lock(&state)?;
    connection.query_row("SELECT state_json FROM app_state WHERE id=1", [], |row| row.get(0)).optional().map_err(|error| error.to_string())
}

#[tauri::command]
pub fn save_state(state_json: String, state: State<'_, DbState>) -> Result<(), String> {
    let value: serde_json::Value = serde_json::from_str(&state_json).map_err(|_| "صيغة بيانات غير صالحة".to_string())?;
    if !value.is_object() { return Err("الحالة يجب أن تكون كائنًا".into()); }
    let mut connection = lock(&state)?;
    let tx = connection.transaction().map_err(|error| error.to_string())?;
    tx.execute("INSERT INTO app_state(id,state_json,updated_at) VALUES(1,?1,?2) ON CONFLICT(id) DO UPDATE SET state_json=excluded.state_json,updated_at=excluded.updated_at", params![state_json, now()]).map_err(|error| error.to_string())?;
    tx.commit().map_err(|error| error.to_string())
}

#[tauri::command]
pub fn database_health(state: State<'_, DbState>) -> Result<HealthReport, String> {
    let connection = lock(&state)?;
    let integrity: String = connection.query_row("PRAGMA integrity_check", [], |row| row.get(0)).map_err(|error| error.to_string())?;
    let journal_mode: String = connection.query_row("PRAGMA journal_mode", [], |row| row.get(0)).map_err(|error| error.to_string())?;
    Ok(HealthReport { ok: integrity == "ok", integrity, schema_version: SCHEMA_VERSION, database_path: state.path.to_string_lossy().to_string(), journal_mode })
}

#[derive(Deserialize)]
pub struct PaymentInput { pub invoice_id: String, pub amount_piasters: i64, pub method: String, pub idempotency_key: String, pub user: String }

fn invoice_net(tx: &Transaction<'_>, invoice_id: &str) -> DbResult<i64> {
    let (discount_type, discount_value, manual): (String, i64, Option<i64>) = tx.query_row("SELECT discount_type,discount_value_piasters,manual_net_piasters FROM invoices WHERE id=?1", params![invoice_id], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)))?;
    let mut statement = tx.prepare("SELECT quantity_milli,unit_price_piasters,discount_type,discount_value_piasters FROM invoice_items WHERE invoice_id=?1")?;
    let rows = statement.query_map(params![invoice_id], |row| Ok((row.get::<_, i64>(0)?, row.get::<_, i64>(1)?, row.get::<_, String>(2)?, row.get::<_, i64>(3)?)))?;
    let mut after_lines = 0i64;
    for row in rows {
        let (quantity, price, line_type, line_discount) = row?;
        let gross = quantity.saturating_mul(price) / 1000;
        let discount = if line_type == "percent" { gross.saturating_mul(line_discount.min(10_000)) / 10_000 } else { line_discount.min(gross) };
        after_lines += (gross - discount).max(0);
    }
    let invoice_discount = if discount_type == "percent" { after_lines.saturating_mul(discount_value.min(10_000)) / 10_000 } else { discount_value.min(after_lines) };
    Ok(manual.unwrap_or(after_lines - invoice_discount).max(0))
}

#[tauri::command]
pub fn record_payment(input: PaymentInput, state: State<'_, DbState>) -> Result<String, String> {
    if input.amount_piasters <= 0 || input.idempotency_key.trim().is_empty() { return Err("المبلغ ومفتاح العملية مطلوبان".into()); }
    let mut connection = lock(&state)?;
    let tx = connection.transaction().map_err(|error| error.to_string())?;
    let result = (|| -> DbResult<String> {
        let duplicate: Option<String> = tx.query_row("SELECT id FROM cash_transactions WHERE idempotency_key=?1", params![&input.idempotency_key], |row| row.get(0)).optional()?;
        if duplicate.is_some() { return Err(DbError::Invalid("تم تسجيل هذه العملية مسبقًا".into())); }
        let (status, paid): (String, i64) = tx.query_row("SELECT status,paid_piasters FROM invoices WHERE id=?1", params![&input.invoice_id], |row| Ok((row.get(0)?, row.get(1)?)))?;
        if ["draft", "quote", "cancelled"].contains(&status.as_str()) { return Err(DbError::Invalid("لا يمكن التحصيل من مسودة أو فاتورة ملغاة".into())); }
        let net = invoice_net(&tx, &input.invoice_id)?;
        if paid + input.amount_piasters > net { return Err(DbError::Invalid("المبلغ يتجاوز المتبقي على الفاتورة".into())); }
        let id = Uuid::new_v4().to_string();
        let number = format!("TR-{}", &id.replace('-', "")[..12]);
        tx.execute("INSERT INTO cash_transactions(id,number,transaction_date,direction,kind,description,party_type,party_id,amount_piasters,method,reference_type,reference_id,idempotency_key,user_name,created_at) SELECT ?1,?2,?3,'in','تحصيل عميل',?4,'customer',customer_id,?5,?6,'invoice',id,?7,?8,?9 FROM invoices WHERE id=?10", params![&id, number, now(), format!("تحصيل من فاتورة {input.invoice_id}"), input.amount_piasters, &input.method, &input.idempotency_key, &input.user, now(), &input.invoice_id])?;
        tx.execute("UPDATE invoices SET paid_piasters=paid_piasters+?1,payment_posted=1,updated_at=?2 WHERE id=?3", params![input.amount_piasters, now(), &input.invoice_id])?;
        audit(&tx, "تحصيل", "invoice", Some(&input.invoice_id), "تسجيل تحصيل مرتبط بالفاتورة", &input.user)?;
        Ok(id)
    })();
    match result { Ok(id) => { tx.commit().map_err(|error| error.to_string())?; Ok(id) }, Err(error) => { let _ = tx.rollback(); Err(map_error(error)) } }
}

#[tauri::command]
pub fn post_invoice(invoice_id: String, user: String, state: State<'_, DbState>) -> Result<(), String> {
    let mut connection = lock(&state)?;
    let tx = connection.transaction().map_err(|error| error.to_string())?;
    let result = (|| -> DbResult<()> {
        let (status, posted): (String, i64) = tx.query_row("SELECT status,inventory_posted FROM invoices WHERE id=?1", params![&invoice_id], |row| Ok((row.get(0)?, row.get(1)?)))?;
        if posted == 1 { return Ok(()); }
        if ["draft", "quote", "cancelled"].contains(&status.as_str()) { return Err(DbError::Invalid("الفاتورة ليست في حالة قابلة للاعتماد".into())); }
        let mut statement = tx.prepare("SELECT item_id,quantity_milli,cost_at_sale_piasters FROM invoice_items WHERE invoice_id=?1 AND item_id IS NOT NULL")?;
        let lines = statement.query_map(params![&invoice_id], |row| Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?, row.get::<_, i64>(2)?)))?.collect::<Result<Vec<_>, _>>()?;
        drop(statement);
        for (item_id, quantity, cost) in lines {
            let changed = tx.execute("UPDATE items SET stock_milli=stock_milli-?1,updated_at=?2 WHERE id=?3 AND stock_milli>=?1", params![quantity, now(), &item_id])?;
            if changed != 1 { return Err(DbError::Invalid(format!("الرصيد غير كافٍ للصنف {item_id}"))); }
            tx.execute("INSERT INTO stock_movements(id,item_id,movement_date,movement_type,quantity_milli,unit_cost_piasters,reference_type,reference_id,note,user_name) VALUES(?1,?2,?3,'sale',?4,?5,'invoice',?6,?7,?8)", params![Uuid::new_v4().to_string(), &item_id, now(), -quantity, cost, &invoice_id, format!("صرف فاتورة {invoice_id}"), &user])?;
        }
        tx.execute("UPDATE invoices SET inventory_posted=1,updated_at=?1 WHERE id=?2", params![now(), &invoice_id])?;
        audit(&tx, "اعتماد", "invoice", Some(&invoice_id), "اعتماد الفاتورة وخصم المخزون", &user)?;
        Ok(())
    })();
    match result { Ok(()) => tx.commit().map_err(|error| error.to_string()), Err(error) => { let _ = tx.rollback(); Err(map_error(error)) } }
}

#[tauri::command]
pub fn backup_database(destination: String, state: State<'_, DbState>) -> Result<(), String> {
    if !(destination.ends_with(".sqlite") || destination.ends_with(".db")) { return Err("اختر مسارًا بامتداد .sqlite أو .db".into()); }
    let connection = lock(&state)?;
    connection.execute("VACUUM INTO ?1", params![destination]).map_err(|error| error.to_string())?;
    Ok(())
}

#[derive(Deserialize)]
pub struct PinInput { pub user_id: String, pub pin: String }
#[tauri::command]
pub fn set_pin(input: PinInput, state: State<'_, DbState>) -> Result<(), String> {
    if !(4..=8).contains(&input.pin.len()) || !input.pin.chars().all(|c| c.is_ascii_digit()) { return Err("PIN يجب أن يكون من 4 إلى 8 أرقام".into()); }
    let salt = SaltString::generate(&mut OsRng);
    let hash = Argon2::default().hash_password(input.pin.as_bytes(), &salt).map_err(|_| "تعذر إنشاء بصمة PIN")?.to_string();
    let connection = lock(&state)?;
    connection.execute("UPDATE users SET pin_hash=?1 WHERE id=?2", params![hash, input.user_id]).map_err(|error| error.to_string())?;
    Ok(())
}
#[tauri::command]
pub fn verify_pin(input: PinInput, state: State<'_, DbState>) -> Result<bool, String> {
    let connection = lock(&state)?;
    let stored: Option<String> = connection.query_row("SELECT pin_hash FROM users WHERE id=?1 AND active=1", params![input.user_id], |row| row.get(0)).optional().map_err(|error| error.to_string())?;
    let Some(stored) = stored else { return Ok(false); };
    if stored.is_empty() { return Ok(false); }
    let parsed = PasswordHash::new(&stored).map_err(|_| "بصمة PIN غير صالحة")?;
    Ok(Argon2::default().verify_password(input.pin.as_bytes(), &parsed).is_ok())
}

#[tauri::command]
pub fn open_data_folder(app: AppHandle, state: State<'_, DbState>) -> Result<(), String> {
    let folder = state.path.parent().ok_or_else(|| "مسار البيانات غير متاح".to_string())?;
    app.opener().open_path(folder, None::<&str>).map_err(|error| error.to_string())
}
#[tauri::command]
pub fn exit_app(app: AppHandle) { app.exit(0); }
