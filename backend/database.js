const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');
const os = require('os');

let db;
let config = {
    openclawPath: `C:\\Users\\${os.userInfo().username}\\.openclaw\\openclaw.json`
};

function initDatabase() {
    return new Promise((resolve, reject) => {
        const dbPath = path.join(__dirname, '../data/apitest.db');
        const dataDir = path.dirname(dbPath);
        
        if (!fs.existsSync(dataDir)) {
            fs.mkdirSync(dataDir, { recursive: true });
        }

        db = new sqlite3.Database(dbPath, (err) => {
            if (err) {
                console.error('数据库连接失败:', err);
                reject(err);
                return;
            }
            console.log('数据库连接成功');

            db.run(`
                CREATE TABLE IF NOT EXISTS api_providers (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL UNIQUE,
                    base_url TEXT NOT NULL DEFAULT '',
                    api_key TEXT NOT NULL DEFAULT '',
                    description TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            `, (err) => {
                if (err) {
                    reject(err);
                    return;
                }
            });
            
            db.run(`ALTER TABLE api_providers ADD COLUMN base_url TEXT NOT NULL DEFAULT ''`, () => {});
            db.run(`ALTER TABLE api_providers ADD COLUMN api_key TEXT NOT NULL DEFAULT ''`, () => {});

            db.run(`
                CREATE TABLE IF NOT EXISTS api_models (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    provider_id INTEGER NOT NULL,
                    name TEXT NOT NULL,
                    model_id TEXT NOT NULL,
                    api_key TEXT NOT NULL,
                    base_url TEXT NOT NULL,
                    model_type TEXT DEFAULT 'text',
                    description TEXT,
                    status TEXT DEFAULT 'active',
                    last_test_time DATETIME,
                    last_test_latency INTEGER,
                    last_test_status TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (provider_id) REFERENCES api_providers(id) ON DELETE CASCADE,
                    UNIQUE(provider_id, model_id)
                )
            `, (err) => {
                if (err) {
                    reject(err);
                    return;
                }
            });

            db.run(`
                CREATE TABLE IF NOT EXISTS settings (
                    key TEXT PRIMARY KEY,
                    value TEXT
                )
            `, (err) => {
                if (err) {
                    reject(err);
                    return;
                }
                
                db.get('SELECT value FROM settings WHERE key = ?', ['openclawPath'], (err, row) => {
                    if (!err && row) {
                        config.openclawPath = row.value;
                    }
                });

                db.get('SELECT COUNT(*) as cnt FROM api_providers', [], (err, row) => {
                    if (!err && row.cnt === 0) {
                        db.run(`INSERT INTO api_providers (name, base_url, api_key, description) VALUES (?, ?, ?, ?)`,
                            ['iflow', 'https://apis.iflow.cn/v1', 'YOUR_API_KEY_HERE', 'iflow AI API'],
                            function(err) {
                                if (!err) {
                                    const providerId = this.lastID;
                                    db.run(`INSERT INTO api_models (provider_id, name, model_id, api_key, base_url, model_type, description, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                                        [providerId, 'Qwen3-Max', 'qwen3-max', 'YOUR_API_KEY_HERE', 'https://apis.iflow.cn/v1', 'text,vision', '通识大模型', 'active']);
                                    db.run(`INSERT INTO api_models (provider_id, name, model_id, api_key, base_url, model_type, description, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                                        [providerId, 'iflow-rome-30ba3b', 'iflow-rome-30ba3b', 'YOUR_API_KEY_HERE', 'https://apis.iflow.cn/v1', 'text', '代码专用模型', 'active']);
                                    console.log('已初始化iflow供应商和预置模型');
                                }
                            });
                    }
                    resolve();
                });
            });
        });
    });
}

function getDb() {
    return db;
}

function getConfig() {
    return config;
}

function setConfig(key, value) {
    config[key] = value;
    const db = getDb();
    db.run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [key, value]);
}

module.exports = { initDatabase, getDb, getConfig, setConfig };
