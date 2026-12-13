// Browser preview only: secrets live in memory and are never persisted or included in backups.
// Desktop deployments should keep these values inside the Rust/OS secret store instead.
let desktopKey = '';
let phoneKey = '';
export const setDesktopKey = (value: string) => { desktopKey = value.trim(); };
export const getDesktopKey = () => desktopKey;
export const setPhoneKey = (value: string) => { phoneKey = value.trim(); };
export const getPhoneKey = () => phoneKey;
