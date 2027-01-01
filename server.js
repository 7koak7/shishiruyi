const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'data.json');

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

if (!fs.existsSync(DATA_FILE)) {
  fs.writeFileSync(DATA_FILE, JSON.stringify({ users: {}, trees: {}, messages: [] }));
}
function readDB() {
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}
function writeDB(db) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2));
}
function fmt(ts) {
  const d = new Date(ts);
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

app.post('/api/auth/login', (req, res) => {
  const db = readDB();
  const { nickname, userId } = req.body;
  let user = userId ? db.users[userId] : null;
  if (!user) {
    const id = 'u_' + Date.now().toString(36);
    user = { id, nickname, avatar_color: '#7b5b3b', created_at: Date.now() };
    db.users[id] = user;
    writeDB(db);
  }
  res.json({ user });
});

app.post('/api/trees', (req, res) => {
  const db = readDB();
  const userId = req.headers['x-user-id'];
  const old = Object.values(db.trees).find(t => t.owner_id === userId);
  if (old) return res.json({ tree: { ...old, id: old.code } });
  const code = Math.random().toString(36).slice(2, 8).toUpperCase();
  const tree = {
    id: 't_' + Date.now().toString(36),
    code,
    owner_id: userId,
    name: req.body.name || db.users[userId].nickname + '的“柿柿如意”树',
    created_at: Date.now()
  };
  db.trees[code] = tree;
  writeDB(db);
  res.json({ tree: { ...tree, id: code } });
});

app.get('/api/trees/:code', (req, res) => {
  const db = readDB();
  const tree = db.trees[req.params.code];
  if (!tree) return res.status(404).json({ error: '福树不存在' });
  const messages = db.messages.filter(m => m.tree_id === tree.id);
  const counts = { lantern: 0, plaque: 0, ribbon: 0 };
  messages.forEach(m => counts[m.ornament_type]++);
  const userId = req.headers['x-user-id'];
  const isOwner = userId === tree.owner_id;
  const unlocked = Date.now() >= new Date('2027-02-05T12:00:00+08:00').getTime();
  res.json({
    tree: { id: tree.code, name: tree.name, ownerId: tree.owner_id, ownerNickname: db.users[tree.owner_id]?.nickname || '' },
    isOwner,
    unlocked,
    counts,
    total: messages.length,
    ornamentLimits: { lantern: 23, plaque: 16, ribbon: 13 },
    messages: messages.sort((a, b) => b.created_at - a.created_at).map(m => {
      const author = db.users[m.author_id];
      return {
        id: m.id,
        type: m.ornament_type,
        text: m.content,
        time: fmt(m.created_at),
        ...(unlocked && isOwner ? { author: author?.nickname, avatarColor: author?.avatar_color } : {})
      };
    })
  });
});

app.post('/api/trees/:code/messages', (req, res) => {
  const db = readDB();
  const tree = db.trees[req.params.code];
  if (!tree) return res.status(404).json({ error: '福树不存在' });
  const userId = req.headers['x-user-id'];
  const messages = db.messages.filter(m => m.tree_id === tree.id);
  const counts = { lantern: 0, plaque: 0, ribbon: 0 };
  messages.forEach(m => counts[m.ornament_type]++);
  if (!req.body.content?.trim()) return res.status(400).json({ error: '请先写下祝福' });
  if (messages.some(m => m.author_id === userId)) return res.status(400).json({ error: '你已经留下过祝福啦' });
  const limits = { lantern: 23, plaque: 16, ribbon: 13 };
  if (counts[req.body.ornamentType] >= limits[req.body.ornamentType]) {
    return res.status(400).json({ error: '这种挂饰已经挂满啦，换一种挂法吧' });
  }
  const msg = {
    id: 'm_' + Date.now().toString(36),
    tree_id: tree.id,
    author_id: userId,
    ornament_type: req.body.ornamentType,
    content: req.body.content.trim(),
    created_at: Date.now()
  };
  db.messages.push(msg);
  writeDB(db);
  res.json({
    message: { id: msg.id, type: msg.ornament_type, text: msg.content, time: fmt(msg.created_at) },
    counts,
    total: messages.length + 1
  });
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public/index.html'));
});

app.listen(PORT, () => console.log('Server running on port ' + PORT));