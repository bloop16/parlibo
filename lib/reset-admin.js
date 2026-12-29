import { cfg, saveCfg } from './store.js';

delete cfg.adminAccount;
delete cfg.loginLock;
cfg.devices = [];
saveCfg();
console.log('Administratorkonto und Gerätekopplungen zurückgesetzt. Jetzt mit der Server-PIN neu einrichten.');
