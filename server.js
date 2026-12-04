const express = require('express');
const multer = require('multer');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static('public'));
app.use('/uploads', express.static('uploads'));

if (!fs.existsSync('uploads')) {
    fs.mkdirSync('uploads');
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, 'uploads/'),
    filename: (req, file, cb) => cb(null, Date.now() + path.extname(file.originalname))
});
const upload = multer({ storage });

const DB_FILE = 'database.json';
let db = { users: [], videos: [], subscriptions: {} };

if (fs.existsSync(DB_FILE)) {
    db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}

function saveDB() {
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

let verificationCodes = {};

// 1. Генерация 4-значного кода без Google-почты
app.post('/api/send-code', (req, res) => {
    const { email } = req.body;
    const code = Math.floor(1000 + Math.random() * 9000).toString();
    verificationCodes[email] = code;
    res.json({ success: true, code });
});

// 2. Проверка кода и вход
app.post('/api/verify-code', (req, res) => {
    const { name, email, code } = req.body;
    if (verificationCodes[email] && verificationCodes[email] === code) {
        delete verificationCodes[email];
        let user = db.users.find(u => u.email === email);
        if (!user) {
            user = {
                id: Date.now().toString(),
                name,
                email,
                avatar: 'https://flaticon.com'
            };
            db.users.push(user);
            saveDB();
        }
        res.json({ success: true, user });
    } else {
        res.status(400).json({ success: false, message: 'Неверный код!' });
    }
});

// 3. Получить все данные
app.get('/api/data', (req, res) => {
    res.json(db);
});

// 4. Загрузить видео
app.post('/api/upload-video', upload.single('videoFile'), (req, res) => {
    const { title, authorId } = req.body;
    if (!req.file) return res.status(400).json({ success: false });

    const newVideo = {
        id: Date.now().toString(),
        title,
        url: `/uploads/${req.file.filename}`,
        authorId,
        likes: [],
        dislikes: []
    };
    db.videos.unshift(newVideo);
    saveDB();
    res.json({ success: true, video: newVideo });
});

// 5. Лайк / Дизлайк
app.post('/api/react', (req, res) => {
    const { videoId, userId, type } = req.body;
    const video = db.videos.find(v => v.id === videoId);
    if (!video) return res.status(404).end();

    if (type === 'like') {
        video.dislikes = video.dislikes.filter(id => id !== userId);
        if (video.likes.includes(userId)) {
            video.likes = video.likes.filter(id => id !== userId);
        } else {
            video.likes.push(userId);
        }
    } else {
        video.likes = video.likes.filter(id => id !== userId);
        if (video.dislikes.includes(userId)) {
            video.dislikes = video.dislikes.filter(id => id !== userId);
        } else {
            video.dislikes.push(userId);
        }
    }
    saveDB();
    res.json({ success: true, video });
});

// 6. Подписка / Отписка
app.post('/api/subscribe', (req, res) => {
    const { userId, channelId } = req.body;
    if (!db.subscriptions[userId]) db.subscriptions[userId] = [];

    if (db.subscriptions[userId].includes(channelId)) {
        db.subscriptions[userId] = db.subscriptions[userId].filter(id => id !== channelId);
    } else {
        db.subscriptions[userId].push(channelId);
    }
    saveDB();
    res.json({ success: true, subs: db.subscriptions[userId] });
});

// 7. Смена аватарки
app.post('/api/avatar', upload.single('avatarFile'), (req, res) => {
    const { userId } = req.body;
    const user = db.users.find(u => u.id === userId);
    if (user && req.file) {
        user.avatar = `/uploads/${req.file.filename}`;
        saveDB();
    }
    res.json({ success: true, user });
});

// 8. Удаление аккаунта
app.delete('/api/user/:id', (req, res) => {
    const userId = req.params.id;
    db.users = db.users.filter(u => u.id !== userId);
    db.videos = db.videos.filter(v => v.authorId !== userId);
    delete db.subscriptions[userId];

    for (let key in db.subscriptions) {
        db.subscriptions[key] = db.subscriptions[key].filter(id => id !== userId);
    }
    db.videos.forEach(v => {
        v.likes = v.likes.filter(id => id !== userId);
        v.dislikes = v.dislikes.filter(id => id !== userId);
    });

    saveDB();
    res.json({ success: true });
});

const PORT = process.env.PORT || 8080;
app.listen(PORT, '0.0.0.0', () => console.log(`ВидеоЛента запущена на порту ${PORT}`));
