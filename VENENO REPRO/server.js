const express = require('express');
const fs = require('fs').promises;
const path = require('path');
const cors = require('cors');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.static('.')); // Servir archivos estáticos

// Endpoint para obtener listas M3U
app.get('/api/lists', async (req, res) => {
    try {
        const lists = [];
        const basePath = 'VENENO REPRO/CANALES';
        
        // Leer carpetas de canales
        const folders = await fs.readdir(basePath);
        
        for (const folder of folders) {
            const folderPath = path.join(basePath, folder);
            const m3uFiles = await fs.readdir(folderPath);
            
            for (const file of m3uFiles) {
                if (file.endsWith('.m3u')) {
                    const filePath = path.join(folderPath, file);
                    const content = await fs.readFile(filePath, 'utf8');
                    const channelCount = (content.match(/#EXTINF:/g) || []).length;
                    
                    lists.push({
                        name: folder,
                        path: filePath,
                        count: channelCount
                    });
                }
            }
        }
        
        res.json(lists);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Endpoint para obtener canales de una lista
app.get('/api/channels/:listPath', async (req, res) => {
    try {
        const listPath = req.params.listPath;
        const content = await fs.readFile(listPath, 'utf8');
        const channels = parseM3U(content);
        res.json(channels);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Endpoint para obtener usuarios
app.get('/api/users', async (req, res) => {
    try {
        const content = await fs.readFile('VENENO REPRO/CANALES/77.72.17.215/USUARIOS.txt', 'utf8');
        const users = content.split('\n')
            .map(line => {
                const [username, password] = line.split('/');
                return { username, password };
            })
            .filter(user => user.username && user.password);
        
        res.json(users);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

function parseM3U(content) {
    const channels = [];
    const lines = content.split('\n');
    let currentChannel = null;

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();

        if (line.startsWith('#EXTINF:')) {
            currentChannel = {
                id: channels.length + 1,
                name: extractChannelName(line),
                group: extractGroupTitle(line),
                quality: extractQuality(line),
                url: '',
                logo: extractLogo(line)
            };
        } else if (line.startsWith('http') && currentChannel) {
            currentChannel.url = line;
            channels.push(currentChannel);
            currentChannel = null;
        }
    }

    return channels;
}

function extractChannelName(line) {
    const match = line.match(/,(.+)$/);
    return match ? match[1].trim() : 'Canal desconocido';
}

function extractGroupTitle(line) {
    const match = line.match(/group-title="([^"]+)"/);
    return match ? match[1].trim() : 'Sin categoría';
}

function extractQuality(line) {
    const name = extractChannelName(line);
    if (name.includes('FHD')) return 'FHD';
    if (name.includes('HD')) return 'HD';
    if (name.includes('SD')) return 'SD';
    return 'Unknown';
}

function extractLogo(line) {
    const match = line.match(/tvg-logo="([^"]+)"/);
    return match ? match[1] : '';
}

app.listen(PORT, () => {
    console.log(`Servidor corriendo en http://localhost:${PORT}`);
});