const express = require('express');
const cors = require('cors');
const path = require('path');
const { initDatabase, getDb } = require('./database');
const apiRoutes = require('./routes/api');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../frontend')));

app.use('/api', apiRoutes);

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

async function startServer() {
    try {
        await initDatabase();
        console.log('数据库初始化成功');
        
        app.listen(PORT, () => {
            console.log(`API模型管理系统已启动: http://localhost:${PORT}`);
        });
    } catch (error) {
        console.error('服务器启动失败:', error);
        process.exit(1);
    }
}

startServer();
