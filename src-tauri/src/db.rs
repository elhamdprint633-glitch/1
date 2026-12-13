use rusqlite::Connection;
use thiserror::Error;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

pub const SCHEMA_VERSION: i64 = 1;
const INITIAL_MIGRATION: &str = include_str!("../../database/migrations/0001_init.sql");

#[derive(Debug, Error)]
pub enum DbError {
    #[error("database error: {0}")]
    Sqlite(#[from] rusqlite::Error),
    #[error("filesystem error: {0}")]
    Io(#[from] std::io::Error),
    #[error("invalid operation: {0}")]
    Invalid(String),
}

pub type DbResult<T> = Result<T, DbError>;

pub struct DbState {
    pub connection: Mutex<Connection>,
    pub path: PathBuf,
}

impl DbState {
    pub fn open(path: impl AsRef<Path>) -> DbResult<Self> {
        let path = path.as_ref().to_path_buf();
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let connection = Connection::open(&path)?;
        connection.busy_timeout(std::time::Duration::from_secs(5))?;
        connection.execute_batch("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;")?;
        connection.execute_batch(INITIAL_MIGRATION)?;
        Ok(Self { connection: Mutex::new(connection), path })
    }
}
