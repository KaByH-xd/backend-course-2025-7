// db.js
const mysql = require('mysql2');
require('dotenv').config();

const pool = mysql.createPool({
    host: process.env.DB_HOST,       // Має бути 'db' для Docker або 'localhost' для локального запуску (якщо є локальна БД)
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

// Перевірка з'єднання при старті
pool.getConnection((err, connection) => {
    if (err) {
        console.error('Помилка підключення до БД:', err.code);
        console.error('Деталі:', err.message);
    } else {
        console.log('Успішне підключення до Бази Даних!');
        connection.release();
    }
});

module.exports = pool.promise(); // Експортуємо promise-версію для зручності (async/await)