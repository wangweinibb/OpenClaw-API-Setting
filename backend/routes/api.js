const express = require('express');
const router = express.Router();
const { getDb, getConfig, setConfig } = require('../database');
const axios = require('axios');

router.get('/providers', (req, res) => {
    const db = getDb();
    db.all('SELECT * FROM api_providers ORDER BY name', [], (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json(rows);
    });
});

router.post('/providers', (req, res) => {
    const { name, base_url, api_key, description } = req.body;
    const db = getDb();
    
    db.run('INSERT INTO api_providers (name, base_url, api_key, description) VALUES (?, ?, ?, ?)',
        [name, base_url, api_key, description || ''],
        function(err) {
            if (err) {
                res.status(500).json({ error: err.message });
                return;
            }
            res.json({ id: this.lastID, name, base_url, api_key, description });
        }
    );
});

router.put('/providers/:id', (req, res) => {
    const { id } = req.params;
    const { name, base_url, api_key, description } = req.body;
    const db = getDb();
    
    db.run('UPDATE api_providers SET name = ?, base_url = ?, api_key = ?, description = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
        [name, base_url, api_key, description, id],
        function(err) {
            if (err) {
                res.status(500).json({ error: err.message });
                return;
            }
            res.json({ id, name, base_url, api_key, description });
        }
    );
});

router.delete('/providers/:id', (req, res) => {
    const { id } = req.params;
    const db = getDb();
    
    db.get('SELECT name FROM api_providers WHERE id = ?', [id], (err, provider) => {
        if (err || !provider) {
            res.status(404).json({ error: 'Provider not found' });
            return;
        }

        const providerName = provider.name;
        
        try {
            const configPath = getConfig().openclawPath;
            if (fs.existsSync(configPath)) {
                const configData = fs.readFileSync(configPath, 'utf8');
                const config = JSON.parse(configData);
                
                if (config.models?.providers?.[providerName]) {
                    delete config.models.providers[providerName];
                    fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf8');
                }
            }
        } catch (e) {
            console.error('Failed to update openclaw.json:', e);
        }

        db.run('DELETE FROM api_providers WHERE id = ?', [id], function(err) {
            if (err) {
                res.status(500).json({ error: err.message });
                return;
            }
            res.json({ message: 'Provider deleted' });
        });
    });
});

router.get('/models', (req, res) => {
    const db = getDb();
    const { provider_id } = req.query;
    
    let sql = `
        SELECT m.*, p.name as provider_name 
        FROM api_models m 
        LEFT JOIN api_providers p ON m.provider_id = p.id
    `;
    let params = [];
    
    if (provider_id) {
        sql += ' WHERE m.provider_id = ?';
        params = [provider_id];
    }
    
    sql += ' ORDER BY p.name, m.name';
    
    db.all(sql, params, (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json(rows);
    });
});

router.post('/models', async (req, res) => {
    const { provider_id, name, model_id, api_key, base_url, model_type, description } = req.body;
    const db = getDb();
    
    try {
        const testResponse = await axios.post(
            `${base_url}/chat/completions`,
            {
                model: model_id,
                messages: [{ role: 'user', content: 'Hi' }],
                max_tokens: 10
            },
            {
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${api_key}`
                },
                timeout: 30000
            }
        );

        const content = testResponse.data?.choices?.[0]?.message?.content;
        const reasoning = testResponse.data?.choices?.[0]?.message?.reasoning;
        if ((!content || content.trim() === '') && (!reasoning || reasoning.trim() === '')) {
            res.status(400).json({ error: '模型未返回有效内容，请检查模型ID是否正确' });
            return;
        }

        db.run(`
            INSERT INTO api_models (provider_id, name, model_id, api_key, base_url, model_type, description, status, last_test_status, last_test_latency)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'active', 'success', ?)
        `, [provider_id, name, model_id, api_key, base_url, model_type || 'text', description || '', testResponse.config.timeout || 0],
            function(err) {
                if (err) {
                    res.status(500).json({ error: err.message });
                    return;
                }
                res.json({ 
                    id: this.lastID, 
                    provider_id, 
                    name, 
                    model_id, 
                    base_url, 
                    model_type: model_type || 'text', 
                    description,
                    status: 'active',
                    last_test_status: 'success'
                });
            }
        );
    } catch (error) {
        let errorMsg = '模型不可用，请检查：\n';
        errorMsg += '1. API密钥是否正确\n';
        errorMsg += '2. 模型ID是否正确\n';
        errorMsg += '3. Base URL是否正确\n';
        
        if (error.response?.data?.error?.message) {
            errorMsg += '\n\n错误: ' + error.response.data.error.message;
        } else if (error.code === 'ECONNREFUSED') {
            errorMsg += '\n无法连接到服务器';
        } else if (error.code === 'ETIMEDOUT') {
            errorMsg += '\n连接超时';
        }
        
        res.status(400).json({ 
            error: errorMsg,
            available: false
        });
    }
});

router.put('/models/:id', (req, res) => {
    const { id } = req.params;
    const { provider_id, name, model_id, api_key, base_url, model_type, description, status } = req.body;
    const db = getDb();
    
    db.run(`
        UPDATE api_models 
        SET provider_id = ?, name = ?, model_id = ?, api_key = ?, base_url = ?, 
            model_type = ?, description = ?, status = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
    `, [provider_id, name, model_id, api_key, base_url, model_type, description, status, id],
        function(err) {
            if (err) {
                res.status(500).json({ error: err.message });
                return;
            }
            res.json({ id, message: 'Model updated' });
        }
    );
});

router.delete('/models/:id', (req, res) => {
    const { id } = req.params;
    const db = getDb();
    
    db.run('DELETE FROM api_models WHERE id = ?', [id], function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json({ message: 'Model deleted' });
    });
});

router.post('/models/:id/test', async (req, res) => {
    const { id } = req.params;
    const db = getDb();
    
    db.get('SELECT * FROM api_models WHERE id = ?', [id], async (err, model) => {
        if (err || !model) {
            res.status(404).json({ error: 'Model not found' });
            return;
        }

        const startTime = Date.now();
        
        async function detectModelType(model, apiKey) {
            const baseUrl = model.base_url;
            
            const imageContent = {
                role: 'user',
                content: [
                    { type: 'text', text: 'Hi' },
                    { type: 'image_url', image_url: { url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' } }
                ]
            };

            try {
                await axios.post(
                    `${baseUrl}/chat/completions`,
                    {
                        model: model.model_id,
                        messages: [imageContent],
                        max_tokens: 10
                    },
                    {
                        headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${apiKey}`
                        },
                        timeout: 30000
                    }
                );
                return 'vision';
            } catch (error) {
                return 'text';
            }
        }
        
        async function detectBothTypes(model, apiKey) {
            const baseUrl = model.base_url;
            const textContent = { role: 'user', content: 'Hi' };
            const imageContent = {
                role: 'user',
                content: [
                    { type: 'text', text: 'Hi' },
                    { type: 'image_url', image_url: { url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' } }
                ]
            };
            
            const types = [];
            
            try {
                const resp = await axios.post(
                    `${baseUrl}/chat/completions`,
                    { model: model.model_id, messages: [textContent], max_tokens: 10 },
                    { headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` }, timeout: 30000 }
                );
                const c = resp.data?.choices?.[0]?.message?.content;
                const r = resp.data?.choices?.[0]?.message?.reasoning;
                if ((c && c.trim()) || (r && r.trim())) {
                    types.push('text');
                }
            } catch (e) {}
            
            try {
                await axios.post(
                    `${baseUrl}/chat/completions`,
                    { model: model.model_id, messages: [imageContent], max_tokens: 10 },
                    { headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` }, timeout: 30000 }
                );
                if (!types.includes('vision')) types.push('vision');
            } catch (e) {}
            
            return types.length > 0 ? types.join(',') : 'text';
        }

        try {
            const response = await axios.post(
                `${model.base_url}/chat/completions`,
                {
                    model: model.model_id,
                    messages: [{ role: 'user', content: 'Hi' }],
                    max_tokens: 10
                },
                {
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${model.api_key}`
                    },
                    timeout: 30000
                }
            );

            const latency = Date.now() - startTime;
            
            const content = response.data?.choices?.[0]?.message?.content;
            const reasoning = response.data?.choices?.[0]?.message?.reasoning;
            if ((!content || content.trim() === '') && (!reasoning || reasoning.trim() === '')) {
                throw new Error('No response content received');
            }
            
            let detectedType = 'text';
            try {
                detectedType = await detectBothTypes(model, model.api_key);
            } catch (e) {
                console.error('Type detection failed:', e.message);
            }
            
            await new Promise((resolve, reject) => {
                db.run(`
                    UPDATE api_models 
                    SET last_test_time = CURRENT_TIMESTAMP, 
                        last_test_latency = ?, 
                        last_test_status = 'success',
                        status = 'active',
                        model_type = ?
                    WHERE id = ?
                `, [latency, detectedType, id], function(err) {
                    if (err) reject(err);
                    else resolve();
                });
            });

            res.json({
                success: true,
                latency,
                modelType: detectedType,
                response: response.data
            });
        } catch (error) {
            const latency = Date.now() - startTime;
            
            await new Promise((resolve, reject) => {
                db.run(`
                    UPDATE api_models 
                    SET last_test_time = CURRENT_TIMESTAMP, 
                        last_test_latency = ?, 
                        last_test_status = 'failed'
                    WHERE id = ?
                `, [latency, id], function(err) {
                    if (err) reject(err);
                    else resolve();
                });
            });

            res.json({
                success: false,
                latency,
                error: error.message
            });
        }
    });
});

router.post('/models/batch-test', async (req, res) => {
    const { model_ids } = req.body;
    const db = getDb();
    
    const results = [];
    
    for (const id of model_ids) {
        await new Promise((resolve) => {
            db.get('SELECT * FROM api_models WHERE id = ?', [id], async (err, model) => {
                if (err || !model) {
                    results.push({ id, success: false, error: 'Model not found' });
                    resolve();
                    return;
                }

                const startTime = Date.now();
                
                try {
                    const response = await axios.post(
                        `${model.base_url}/chat/completions`,
                        {
                            model: model.model_id,
                            messages: [{ role: 'user', content: 'Hi' }],
                            max_tokens: 10
                        },
                        {
                            headers: {
                                'Content-Type': 'application/json',
                                'Authorization': `Bearer ${model.api_key}`
                            },
                            timeout: 30000
                        }
                    );

                    const latency = Date.now() - startTime;
                    
                    const content = response.data?.choices?.[0]?.message?.content;
                    if (!content || content.trim() === '') {
                        throw new Error('No response content received');
                    }
                    
                    db.run(`
                        UPDATE api_models 
                        SET last_test_time = CURRENT_TIMESTAMP, 
                            last_test_latency = ?, 
                            last_test_status = 'success',
                            status = 'active'
                        WHERE id = ?
                    `, [latency, id]);

                    results.push({ id, success: true, latency });
                } catch (error) {
                    const latency = Date.now() - startTime;
                    
                    db.run(`
                        UPDATE api_models 
                        SET last_test_time = CURRENT_TIMESTAMP, 
                            last_test_latency = ?, 
                            last_test_status = 'failed'
                        WHERE id = ?
                    `, [latency, id]);

                    results.push({ id, success: false, latency, error: error.message });
                }
                resolve();
            });
        });
    }
    
    res.json(results);
});

router.post('/import', (req, res) => {
    const { providers } = req.body;
    const db = getDb();
    
    const results = [];
    
    providers.forEach(provider => {
        db.run('INSERT OR IGNORE INTO api_providers (name, description) VALUES (?, ?)',
            [provider.name, provider.description || ''],
            function(err) {
                if (err) {
                    results.push({ name: provider.name, error: err.message });
                    return;
                }
                
                const providerId = this.lastID;
                
                if (provider.models && provider.models.length > 0) {
                    provider.models.forEach(model => {
                        db.run(`
                            INSERT OR IGNORE INTO api_models 
                            (provider_id, name, model_id, api_key, base_url, model_type, description)
                            VALUES (?, ?, ?, ?, ?, ?, ?)
                        `, [
                            providerId,
                            model.name,
                            model.model_id,
                            model.api_key,
                            model.base_url,
                            model.model_type || 'text',
                            model.description || ''
                        ], function(err) {
                            if (err) {
                                results.push({ model: model.name, error: err.message });
                            } else {
                                results.push({ model: model.name, success: true });
                            }
                        });
                    });
                } else {
                    results.push({ name: provider.name, success: true });
                }
            }
        );
    });
    
    setTimeout(() => {
        res.json({ message: 'Import completed', results });
    }, 1000);
});

router.get('/stats', (req, res) => {
    const db = getDb();
    const stats = { total: 0, active: 0, failed: 0, avgLatency: 0 };
    let completed = 0;
    
    function checkComplete() {
        completed++;
        if (completed === 4) {
            res.json(stats);
        }
    }
    
    db.get('SELECT COUNT(*) as total FROM api_models', [], (err, row) => {
        if (!err && row) stats.total = row.total;
        checkComplete();
    });
    
    db.get("SELECT COUNT(*) as active FROM api_models WHERE last_test_status = 'success'", [], (err, row) => {
        if (!err && row) stats.active = row.active;
        checkComplete();
    });
    
    db.get("SELECT COUNT(*) as failed FROM api_models WHERE last_test_status = 'failed'", [], (err, row) => {
        if (!err && row) stats.failed = row.failed;
        checkComplete();
    });
    
    db.get('SELECT AVG(last_test_latency) as avg_latency FROM api_models WHERE last_test_latency IS NOT NULL', [], (err, row) => {
        if (!err && row && row.avg_latency) stats.avgLatency = Math.round(row.avg_latency);
        checkComplete();
    });
});

const fs = require('fs');
const path = require('path');

router.post('/set-default-model', (req, res) => {
    const { model_id } = req.body;
    
    if (!model_id) {
        res.status(400).json({ error: 'model_id is required' });
        return;
    }

    const configPath = getConfig().openclawPath;
    const db = getDb();
    
    db.get(`
        SELECT m.*, p.name as provider_name 
        FROM api_models m 
        LEFT JOIN api_providers p ON m.provider_id = p.id 
        WHERE m.model_id = ?
    `, [model_id], (err, model) => {
        if (err || !model) {
            res.status(404).json({ error: 'Model not found' });
            return;
        }

        let fullModelId = model.model_id;
        if (!fullModelId.startsWith(`${model.provider_name}/`)) {
            fullModelId = `${model.provider_name}/${model.model_id}`;
        }
        
        try {
            const configData = fs.readFileSync(configPath, 'utf8');
            const config = JSON.parse(configData);

            if (!config.models) {
                config.models = { mode: 'replace', providers: {} };
            }
            if (!config.models.providers) {
                config.models.providers = {};
            }

            const providerConfig = config.models.providers[model.provider_name];
            let isNewProvider = false;
            
            if (!providerConfig) {
                config.models.providers[model.provider_name] = {
                    baseUrl: model.base_url,
                    apiKey: model.api_key,
                    auth: 'api-key',
                    api: 'openai-completions',
                    models: []
                };
                isNewProvider = true;
            }

            let providerModels = config.models.providers[model.provider_name].models || [];
            providerModels = providerModels.filter(m => m.id !== fullModelId && m.id !== model.model_id);
            providerModels.push({
                id: fullModelId,
                name: model.name
            });
            
            config.models.providers[model.provider_name].models = providerModels;

            config.agents.defaults.model.primary = fullModelId;
            config.agents.list[0].model = fullModelId;

            fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf8');

            res.json({ 
                success: true, 
                message: 'Default model updated and provider config added',
                model: fullModelId,
                provider: model.provider_name,
                configAdded: isNewProvider
            });
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });
});

router.get('/get-default-model', (req, res) => {
    const configPath = getConfig().openclawPath;
    
    try {
        const configData = fs.readFileSync(configPath, 'utf8');
        const config = JSON.parse(configData);
        res.json({
            primary: config.agents?.defaults?.model?.primary,
            agentModel: config.agents?.list?.[0]?.model
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.get('/config', (req, res) => {
    res.json({
        openclawPath: getConfig().openclawPath
    });
});

router.post('/config', (req, res) => {
    const { openclawPath } = req.body;
    
    if (!openclawPath) {
        res.status(400).json({ error: 'openclawPath is required' });
        return;
    }
    
    setConfig('openclawPath', openclawPath);
    res.json({ 
        success: true, 
        message: 'Configuration updated',
        openclawPath 
    });
});

module.exports = router;
