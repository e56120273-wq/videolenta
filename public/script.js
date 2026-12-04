let currentUser = JSON.parse(localStorage.getItem('videolenta_user')) || null;
let allData = { videos: [], users: [], subscriptions: {} };
let currentVideoId = null;
let currentVideoAuthorId = null;

const inputs = document.querySelectorAll('.code-input');
inputs.forEach((input, idx) => {
    input.addEventListener('input', () => {
        if (input.value && idx < 3) inputs[idx + 1].focus();
    });
    input.addEventListener('keydown', (e) => {
        if (e.key === 'Backspace' && !input.value && idx > 0) inputs[idx - 1].focus();
    });
});

window.onload = async () => {
    if (currentUser) {
        await loadData();
        const exists = allData.users.find(u => u.id === currentUser.id);
        if (exists) {
            currentUser = exists;
            enterSite();
        } else {
            localStorage.removeItem('videolenta_user');
            currentUser = null;
        }
    }
};

async function sendCode() {
    const name = document.getElementById('reg-name').value.trim();
    const email = document.getElementById('reg-email').value.trim();
    if (!name || !email) return alert('Напишите имя и почту!');

    try {
        const res = await fetch('/api/send-code', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, email })
        });
        if (res.ok) {
            document.getElementById('auth-screen').classList.add('hidden');
            document.getElementById('code-screen').classList.remove('hidden');
            inputs[0].focus();
        } else {
            alert('Сервер не смог отправить письмо! Проверьте почту и пароль приложения в server.js');
        }
    } catch (e) {
        alert('Ошибка соединения с сервером');
    }
}

async function verifyCode() {
    const name = document.getElementById('reg-name').value.trim();
    const email = document.getElementById('reg-email').value.trim();
    const code = Array.from(inputs).map(i => i.value).join('');

    const res = await fetch('/api/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, code })
    });
    const data = await res.json();

    if (data.success) {
        currentUser = data.user;
        localStorage.setItem('videolenta_user', JSON.stringify(currentUser));
        enterSite();
    } else {
        document.getElementById('code-error').innerText = 'Неверный 4-значный код! Попробуйте снова.';
    }
}

async function enterSite() {
    document.getElementById('auth-screen').classList.add('hidden');
    document.getElementById('code-screen').classList.add('hidden');
    document.getElementById('main-screen').classList.remove('hidden');
    document.getElementById('my-header-avatar').src = currentUser.avatar;
    await loadData();
    showHome();
}

async function loadData() {
    const res = await fetch('/api/data');
    allData = await res.json();
}

function showHome() {
    document.getElementById('watch-view').classList.add('hidden');
    document.getElementById('channel-view').classList.add('hidden');
    document.getElementById('video-feed').classList.remove('hidden');
    document.getElementById('player').pause();

    const feed = document.getElementById('video-feed');
    feed.innerHTML = '';

    if (allData.videos.length === 0) {
        feed.innerHTML = '<p style="color:#777;">В ВидеоЛенте пока нет видео. Нажмите «Загрузить видео» сверху справа!</p>';
        return;
    }

    allData.videos.forEach(video => {
        const author = allData.users.find(u => u.id === video.authorId) || { name: 'Автор', avatar: '' };
        const card = document.createElement('div');
        card.className = 'video-card';
        card.innerHTML = `
            <video src="${video.url}" onclick="openVideo('${video.id}')"></video>
            <div class="video-info">
                <img src="${author.avatar}" class="avatar-small" onclick="openChannel('${author.id}')">
                <div onclick="openVideo('${video.id}')">
                    <b>${video.title}</b><br>
                    <small style="color:#666;">${author.name}</small>
                </div>
            </div>
        `;
        feed.appendChild(card);
    });
}

function openVideo(videoId) {
    currentVideoId = videoId;
    const video = allData.videos.find(v => v.id === videoId);
    const author = allData.users.find(u => u.id === video.authorId);
    currentVideoAuthorId = author.id;

    document.getElementById('video-feed').classList.add('hidden');
    document.getElementById('channel-view').classList.add('hidden');
    document.getElementById('watch-view').classList.remove('hidden');

    document.getElementById('player').src = video.url;
    document.getElementById('watch-title').innerText = video.title;
    document.getElementById('watch-author-avatar').src = author.avatar;
    document.getElementById('watch-author-name').innerText = author.name;

    updateVideoUI(video);
}

function updateVideoUI(video) {
    document.getElementById('like-count').innerText = video.likes.length;
    document.getElementById('dislike-count').innerText = video.dislikes.length;

    document.getElementById('like-btn').className = video.likes.includes(currentUser.id) ? 'active-reaction' : '';
    document.getElementById('dislike-btn').className = video.dislikes.includes(currentUser.id) ? 'active-reaction' : '';

    const mySubs = allData.subscriptions[currentUser.id] || [];
    const subBtn = document.getElementById('sub-btn');
    if (mySubs.includes(currentVideoAuthorId)) {
        subBtn.className = 'btn-red';
        subBtn.innerText = 'Вы подписаны';
    } else {
        subBtn.className = 'btn-gray';
        subBtn.innerText = 'Подписаться';
    }
}

async function react(type) {
    const res = await fetch('/api/react', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ videoId: currentVideoId, userId: currentUser.id, type })
    });
    const data = await res.json();
    await loadData();
    updateVideoUI(data.video);
}

function handleSubscribeClick() {
    const mySubs = allData.subscriptions[currentUser.id] || [];
    if (mySubs.includes(currentVideoAuthorId)) {
        const author = allData.users.find(u => u.id === currentVideoAuthorId);
        document.getElementById('unsub-text').innerText = `Вы реально хотите отписаться от ${author.name}?`;
        document.getElementById('unsub-modal').classList.remove('hidden');
    } else {
        toggleSubscribe();
    }
}

async function confirmUnsubscribe() {
    closeUnsubModal();
    await toggleSubscribe();
}

function closeUnsubModal() {
    document.getElementById('unsub-modal').classList.add('hidden');
}

async function toggleSubscribe() {
    await fetch('/api/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: currentUser.id, channelId: currentVideoAuthorId })
    });
    await loadData();
    const video = allData.videos.find(v => v.id === currentVideoId);
    updateVideoUI(video);
}

function openChannel(channelId) {
    document.getElementById('video-feed').classList.add('hidden');
    document.getElementById('watch-view').classList.add('hidden');
    document.getElementById('channel-view').classList.remove('hidden');
    document.getElementById('player').pause();

    const author = allData.users.find(u => u.id === channelId);
    document.getElementById('channel-avatar').src = author.avatar;
    document.getElementById('channel-name').innerText = author.name;

    if (channelId === currentUser.id) {
        document.getElementById('owner-settings').classList.remove('hidden');
    } else {
        document.getElementById('owner-settings').classList.add('hidden');
    }

    const list = document.getElementById('channel-videos');
    list.innerHTML = '';
    const userVideos = allData.videos.filter(v => v.authorId === channelId);

    if (userVideos.length === 0) {
        list.innerHTML = '<p style="color:#777;">На этом канале пока нет видео.</p>';
        return;
    }

    userVideos.forEach(video => {
        const card = document.createElement('div');
        card.className = 'video-card';
        card.innerHTML = `
            <video src="${video.url}" onclick="openVideo('${video.id}')"></video>
            <div class="video-info" onclick="openVideo('${video.id}')"><b>${video.title}</b></div>
        `;
        list.appendChild(card);
    });
}

function openUploadModal() { document.getElementById('upload-modal').classList.remove('hidden'); }
function closeUploadModal() { document.getElementById('upload-modal').classList.add('hidden'); }

async function uploadVideo() {
    const title = document.getElementById('video-title').value.trim();
    const file = document.getElementById('video-file').files[0];
    if (!title || !file) return alert('Укажите название и выберите видеофайл!');

    const formData = new FormData();
    formData.append('title', title);
    formData.append('authorId', currentUser.id);
    formData.append('videoFile', file);

    await fetch('/api/upload-video', { method: 'POST', body: formData });
    document.getElementById('video-title').value = '';
    document.getElementById('video-file').value = '';
    closeUploadModal();
    await loadData();
    showHome();
}

async function uploadAvatar(input) {
    const file = input.files[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('userId', currentUser.id);
    formData.append('avatarFile', file);

    const res = await fetch('/api/avatar', { method: 'POST', body: formData });
    const data = await res.json();
    currentUser = data.user;
    localStorage.setItem('videolenta_user', JSON.stringify(currentUser));
    document.getElementById('my-header-avatar').src = currentUser.avatar;
    await loadData();
    openChannel(currentUser.id);
}
async function deleteAccount() {
if (!confirm('Вы точно хотите удалить свой аккаунт и все видео навсегда?')) return;
await fetch(/api/user/${currentUser.id}, { method: 'DELETE' });
localStorage.removeItem('videolenta_user');
location.reload();
}
