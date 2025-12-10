const express = require('express');
require('dotenv').config();
const { program } = require('commander');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const swaggerJsDoc = require('swagger-jsdoc');
const swaggerUi = require('swagger-ui-express');
const db = require('./db');

program
  .option('-h, --host <address>', 'server address')
  .option('-p, --port <number>', 'server port')
  .option('-c, --cache <path>', 'cache directory');

program.parse(process.argv);
const options = program.opts();

const host = options.host || process.env.HOST || '0.0.0.0';
const port = options.port || process.env.PORT || 3000;
const cacheDir = options.cache || process.env.CACHE || './cache'; 

const cachePath = path.resolve(cacheDir);

if (!fs.existsSync(cachePath)) {
    console.log(`Директорія '${cachePath}' не існує. Створюємо...`);
    fs.mkdirSync(cachePath, { recursive: true });
}

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// --- Swagger Config (Без коментарів - надійний метод) ---
const swaggerOptions = {
    definition: {
        openapi: '3.0.0',
        info: {
            title: 'Inventory API',
            version: '1.0.0',
            description: 'API сервісу інвентаризації (MySQL)',
        },
        servers: [
            { url: `http://localhost:${port}`, description: 'Main Server' }
        ],
        // Описуємо шляхи тут, щоб уникнути помилок відступів
        paths: {
            '/register': {
                post: {
                    summary: 'Реєстрація нового пристрою',
                    requestBody: {
                        content: {
                            'multipart/form-data': {
                                schema: {
                                    type: 'object',
                                    properties: {
                                        inventory_name: { type: 'string' },
                                        description: { type: 'string' },
                                        photo: { type: 'string', format: 'binary' }
                                    }
                                }
                            }
                        }
                    },
                    responses: {
                        201: { description: 'Created' },
                        400: { description: 'Bad Request' }
                    }
                }
            },
            '/inventory': {
                get: {
                    summary: 'Отримати список всіх речей',
                    responses: {
                        200: { description: 'Список' }
                    }
                }
            },
            '/inventory/{id}': {
                get: {
                    summary: 'Отримати річ за ID',
                    parameters: [
                        { in: 'path', name: 'id', required: true, schema: { type: 'string' } }
                    ],
                    responses: {
                        200: { description: 'Found' },
                        404: { description: 'Not Found' }
                    }
                },
                put: {
                    summary: 'Оновити дані',
                    parameters: [
                        { in: 'path', name: 'id', required: true, schema: { type: 'string' } }
                    ],
                    requestBody: {
                        content: {
                            'application/json': {
                                schema: {
                                    type: 'object',
                                    properties: {
                                        name: { type: 'string' },
                                        description: { type: 'string' }
                                    }
                                }
                            }
                        }
                    },
                    responses: {
                        200: { description: 'Updated' }
                    }
                },
                delete: {
                    summary: 'Видалити річ',
                    parameters: [
                        { in: 'path', name: 'id', required: true, schema: { type: 'string' } }
                    ],
                    responses: {
                        200: { description: 'Deleted' }
                    }
                }
            },
            '/inventory/{id}/photo': {
                get: {
                    summary: 'Отримати фото',
                    parameters: [
                        { in: 'path', name: 'id', required: true, schema: { type: 'string' } }
                    ],
                    responses: {
                        200: { description: 'Image file' },
                        404: { description: 'Not Found' }
                    }
                }
            }
        }
    },
    apis: [], // Не скануємо файли, бо все описали вище
};

const swaggerDocs = swaggerJsDoc(swaggerOptions);
app.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerDocs));

// --- Multer Config ---
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, cachePath);
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
    }
});
const upload = multer({ storage: storage });

// --- ENDPOINTS ---

app.post('/register', upload.single('photo'), async (req, res) => {
    try {
        const { inventory_name, description } = req.body;
        if (!inventory_name) {
            return res.status(400).send('Bad Request: inventory_name is required');
        }

        const photoFilename = req.file ? req.file.filename : null;
        const sql = 'INSERT INTO items (name, description, photo) VALUES (?, ?, ?)';
        await db.query(sql, [inventory_name, description || '', photoFilename]);

        res.status(201).send('Created');
    } catch (err) {
        console.error(err);
        res.status(500).send('Database Error');
    }
});

app.get('/inventory', async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM items');
        const response = rows.map(item => ({
            ...item,
            photoUrl: item.photo ? `http://${host === '0.0.0.0' ? 'localhost' : host}:${port}/inventory/${item.id}/photo` : null
        }));
        res.status(200).json(response);
    } catch (err) {
        console.error(err);
        res.status(500).send('Database Error');
    }
});

app.get('/inventory/:id', async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM items WHERE id = ?', [req.params.id]);
        if (rows.length === 0) return res.status(404).send('Not Found');
        
        const item = rows[0];
        const response = {
            ...item,
            photoUrl: item.photo ? `http://${host === '0.0.0.0' ? 'localhost' : host}:${port}/inventory/${item.id}/photo` : null
        };
        res.status(200).json(response);
    } catch (err) {
        console.error(err);
        res.status(500).send('Database Error');
    }
});

app.get('/inventory/:id/photo', async (req, res) => {
    try {
        const [rows] = await db.query('SELECT photo FROM items WHERE id = ?', [req.params.id]);
        if (rows.length === 0 || !rows[0].photo) return res.status(404).send('Not Found');

        const filePath = path.join(cachePath, rows[0].photo);
        if (fs.existsSync(filePath)) {
            res.setHeader('Content-Type', 'image/jpeg');
            res.sendFile(filePath);
        } else {
            res.status(404).send('File not found on disk');
        }
    } catch (err) {
        console.error(err);
        res.status(500).send('Database Error');
    }
});

app.put('/inventory/:id', async (req, res) => {
    try {
        const { name, description } = req.body;
        if (name) await db.query('UPDATE items SET name = ? WHERE id = ?', [name, req.params.id]);
        if (description) await db.query('UPDATE items SET description = ? WHERE id = ?', [description, req.params.id]);
        res.status(200).send('Updated');
    } catch (err) {
        console.error(err);
        res.status(500).send('Database Error');
    }
});

app.delete('/inventory/:id', async (req, res) => {
    try {
        const [rows] = await db.query('SELECT photo FROM items WHERE id = ?', [req.params.id]);
        if (rows.length === 0) return res.status(404).send('Not Found');

        await db.query('DELETE FROM items WHERE id = ?', [req.params.id]);

        if (rows[0].photo) {
            const filePath = path.join(cachePath, rows[0].photo);
            if (fs.existsSync(filePath)) {
                try { fs.unlinkSync(filePath); } catch (e) { console.error(e); }
            }
        }
        res.status(200).send('Deleted');
    } catch (err) {
        console.error(err);
        res.status(500).send('Database Error');
    }
});

// HTML Форми
app.get('/RegisterForm.html', (req, res) => res.sendFile(path.join(__dirname, 'RegisterForm.html')));
app.get('/SearchForm.html', (req, res) => res.sendFile(path.join(__dirname, 'SearchForm.html')));

app.listen(port, host, () => {
    console.log(`Сервер запущено: http://${host}:${port}`);
    console.log(`Документація API: http://${host}:${port}/docs`);
    console.log(`Кеш директорія: ${cachePath}`);
});