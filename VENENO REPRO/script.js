[file name]: script.js
[file content begin]
// Clase principal del reproductor IPTV
class IPTVPlayer {
    constructor() {
        // Estado del sistema
        this.currentList = null;
        this.currentChannel = null;
        this.users = [];
        this.availableUsers = [];
        this.usedUsers = [];
        this.blockedUsers = [];
        this.channels = [];
        this.channelGroups = {};
        this.currentCredentials = null;
        
        // Estado de reproducción
        this.isPlaying = false;
        this.isTestingConnection = false;
        this.isBuffering = false;
        
        // Elementos del DOM
        this.videoPlayer = null;
        this.hls = null;
        
        // Configuración
        this.config = {
            maxRetries: 5,
            retryDelay: 2000,
            connectionTimeout: 10000,
            autoPlay: true,
            preferHls: true,
            muteOnStart: true,
            autoScrollLogs: true,
            showPasswords: false,
            currentServer: '77.72.17.215'
        };
        
        // Estadísticas
        this.connectionAttempts = 0;
        this.successfulConnections = 0;
        this.failedConnections = 0;
        this.retryCount = 0;
        this.lastConnectionTime = null;
        this.uptimeStart = Date.now();
        this.currentStreamUrl = null;
        
        // Timeouts e intervalos
        this.connectionTimeoutId = null;
        this.connectionCheckInterval = null;
        this.healthCheckInterval = null;
        this.uptimeInterval = null;
        
        // Logs
        this.systemLogs = [];
        this.errorLogs = [];
        this.connectionHistory = [];
        
        // Compatibilidad
        this.supportsHls = false;
        this.supportsMpegUrl = false;
        this.browserInfo = {};
        
        // Inicializar
        this.init();
    }

    // ============================================
    // INICIALIZACIÓN DEL SISTEMA
    // ============================================

    async init() {
        try {
            this.updateStatus('Iniciando sistema VENENO REPRO...', 'connecting');
            this.addSystemLog('Sistema VENENO REPRO inicializando...', 'info');
            
            // 1. Detectar compatibilidad del navegador
            await this.detectBrowserCompatibility();
            
            // 2. Cargar configuración guardada
            await this.loadConfig();
            
            // 3. Cargar usuarios desde archivo
            await this.loadUsers();
            
            // 4. Cargar listas M3U disponibles
            await this.loadLists();
            
            // 5. Configurar eventos
            this.setupEventListeners();
            
            // 6. Iniciar monitores
            this.startMonitors();
            
            // 7. Actualizar UI inicial
            this.updateUI();
            
            this.updateStatus('Sistema listo', 'connected');
            this.addSystemLog('Sistema VENENO REPRO completamente operativo', 'success');
            
        } catch (error) {
            this.handleCriticalError('Error inicializando sistema', error);
        }
    }

    async detectBrowserCompatibility() {
        try {
            const video = document.createElement('video');
            
            // Detectar soporte para diferentes formatos
            this.supportsHls = typeof Hls !== 'undefined' || 
                              video.canPlayType('application/vnd.apple.mpegurl') !== '' ||
                              video.canPlayType('application/x-mpegURL') !== '';
            
            this.supportsMpegUrl = video.canPlayType('video/mp2t') !== '';
            
            // Información del navegador
            this.browserInfo = {
                userAgent: navigator.userAgent,
                platform: navigator.platform,
                language: navigator.language,
                online: navigator.onLine,
                cookieEnabled: navigator.cookieEnabled,
                hlsSupport: this.supportsHls,
                mpegUrlSupport: this.supportsMpegUrl,
                hlsJsLoaded: typeof Hls !== 'undefined'
            };
            
            this.addSystemLog(`Compatibilidad detectada: HLS=${this.supportsHls}, MPEG-TS=${this.supportsMpegUrl}`, 'info');
            
            // Mostrar advertencias si es necesario
            if (!this.supportsHls && !this.supportsMpegUrl) {
                this.addSystemLog('ADVERTENCIA: Navegador puede no soportar streams IPTV directamente', 'warning');
                this.addSystemLog('Se recomienda usar Chrome/Edge o instalar HLS.js', 'warning');
            }
            
        } catch (error) {
            this.addError('Error detectando compatibilidad', error);
        }
    }

    async loadConfig() {
        try {
            // Intentar cargar configuración guardada
            const savedConfig = localStorage.getItem('veneno_player_config');
            if (savedConfig) {
                this.config = { ...this.config, ...JSON.parse(savedConfig) };
                this.addSystemLog('Configuración cargada desde almacenamiento local', 'info');
            }
            
            // Aplicar configuración a la UI
            this.applyConfigToUI();
            
        } catch (error) {
            this.addError('Error cargando configuración', error);
        }
    }

    applyConfigToUI() {
        try {
            // Aplicar configuración a elementos del DOM si existen
            if (document.getElementById('maxRetries')) {
                document.getElementById('maxRetries').value = this.config.maxRetries;
            }
            if (document.getElementById('retryDelay')) {
                document.getElementById('retryDelay').value = this.config.retryDelay;
            }
            if (document.getElementById('connectionTimeout')) {
                document.getElementById('connectionTimeout').value = this.config.connectionTimeout;
            }
            if (document.getElementById('autoPlay')) {
                document.getElementById('autoPlay').checked = this.config.autoPlay;
            }
            if (document.getElementById('preferHls')) {
                document.getElementById('preferHls').checked = this.config.preferHls;
            }
            if (document.getElementById('muteOnStart')) {
                document.getElementById('muteOnStart').checked = this.config.muteOnStart;
            }
            if (document.getElementById('autoScrollLogs')) {
                document.getElementById('autoScrollLogs').checked = this.config.autoScrollLogs;
            }
            if (document.getElementById('showPasswords')) {
                document.getElementById('showPasswords').checked = this.config.showPasswords;
                this.updateCredentialsDisplay();
            }
            
        } catch (error) {
            this.addError('Error aplicando configuración a UI', error);
        }
    }

    saveConfig() {
        try {
            localStorage.setItem('veneno_player_config', JSON.stringify(this.config));
            this.addSystemLog('Configuración guardada', 'success');
        } catch (error) {
            this.addError('Error guardando configuración', error);
        }
    }

    async loadUsers() {
        try {
            this.addSystemLog('Cargando usuarios desde USUARIOS.txt...', 'info');
            
            // Intentar cargar desde el servidor actual
            const server = this.config.currentServer || '77.72.17.215';
            const usersUrl = `http://${server}/USUARIOS.txt`;
            
            // Intentar cargar desde el servidor
            let usersText = '';
            try {
                const response = await fetch(usersUrl, { 
                    mode: 'cors',
                    cache: 'no-cache'
                });
                if (response.ok) {
                    usersText = await response.text();
                } else {
                    throw new Error(`HTTP ${response.status}`);
                }
            } catch (fetchError) {
                this.addSystemLog('No se pudo cargar usuarios desde el servidor, usando datos locales', 'warning');
                // Usar datos de ejemplo como respaldo
                usersText = document.getElementById('usuariosData')?.textContent || '';
            }
            
            // Parsear usuarios
            const lines = usersText.split('\n');
            this.users = [];
            
            lines.forEach((line, index) => {
                const trimmedLine = line.trim();
                if (!trimmedLine || trimmedLine.startsWith('http://') || trimmedLine.includes('&output=')) {
                    return; // Saltar líneas no válidas
                }
                
                const parts = trimmedLine.split('/');
                if (parts.length >= 2) {
                    const username = parts[0].trim();
                    const password = parts[1].trim();
                    
                    if (username && password) {
                        this.users.push({
                            id: index + 1,
                            username: username,
                            password: password,
                            status: 'available',
                            lastUsed: null,
                            successCount: 0,
                            failureCount: 0,
                            blocked: false,
                            lastError: null,
                            server: server
                        });
                    }
                }
            });
            
            // Si no hay usuarios, usar los 5 de ejemplo
            if (this.users.length === 0) {
                const exampleUsers = [
                    'vistol/sxwKETAT8JSr',
                    'alccabanillas/Bg7cc5mm3b69',
                    'AdrianIF4/B69SsNZe8t',
                    'Agarciazumb.ac/IGo5lPVTeuuIFlX',
                    'AdriDM2/ucuNkKbNnNpm'
                ];
                
                this.users = exampleUsers.map((line, index) => {
                    const [username, password] = line.split('/');
                    return {
                        id: index + 1,
                        username: username?.trim(),
                        password: password?.trim(),
                        status: 'available',
                        lastUsed: null,
                        successCount: 0,
                        failureCount: 0,
                        blocked: false,
                        lastError: null,
                        server: server
                    };
                }).filter(user => user.username && user.password);
            }
            
            this.availableUsers = [...this.users];
            
            this.updateUserCount();
            this.renderCredentialsList();
            this.addSystemLog(`${this.users.length} usuarios cargados exitosamente`, 'success');
            
        } catch (error) {
            this.addError('Error crítico cargando usuarios', error);
            // Cargar usuarios mínimos como respaldo
            this.loadMinimalUsers();
        }
    }

    loadMinimalUsers() {
        try {
            // Usuarios mínimos de respaldo
            const minimalUsers = [
                { username: 'vistol', password: 'sxwKETAT8JSr' },
                { username: 'alccabanillas', password: 'Bg7cc5mm3b69' },
                { username: 'AdrianIF4', password: 'B69SsNZe8t' },
                { username: 'Agarciazumb.ac', password: 'IGo5lPVTeuuIFlX' },
                { username: 'AdriDM2', password: 'ucuNkKbNnNpm' }
            ];
            
            this.users = minimalUsers.map((user, index) => ({
                id: index + 1,
                username: user.username,
                password: user.password,
                status: 'available',
                lastUsed: null,
                successCount: 0,
                failureCount: 0,
                blocked: false,
                lastError: null,
                server: '77.72.17.215'
            }));
            
            this.availableUsers = [...this.users];
            this.updateUserCount();
            this.renderCredentialsList();
            this.addSystemLog(`${this.users.length} usuarios mínimos cargados`, 'warning');
            
        } catch (error) {
            this.addError('Error cargando usuarios mínimos', error);
        }
    }

    async loadLists() {
        try {
            this.addSystemLog('Buscando listas M3U disponibles...', 'info');
            
            // En un entorno real, esto escanearía el sistema de archivos
            const lists = [
                { 
                    name: 'Servidor Principal (77.72.17.215)', 
                    path: '/CANALES/77.72.17.215/lista.m3u', 
                    count: 156,
                    lastModified: new Date().toISOString(),
                    server: '77.72.17.215:80'
                },
                { 
                    name: 'Lista de Prueba', 
                    path: '/CANALES/test/lista.m3u', 
                    count: 42,
                    lastModified: new Date(Date.now() - 86400000).toISOString(),
                    server: 'test.server.com:8080'
                }
            ];
            
            this.renderLists(lists);
            this.addSystemLog(`${lists.length} listas M3U encontradas`, 'success');
            
        } catch (error) {
            this.addError('Error cargando listas M3U', error);
        }
    }

    startMonitors() {
        // Monitor de uptime
        this.uptimeInterval = setInterval(() => {
            this.updateUptime();
        }, 1000);
        
        // Monitor de salud del sistema
        setInterval(() => {
            this.checkSystemHealth();
        }, 30000); // Cada 30 segundos
        
        this.addSystemLog('Monitores del sistema iniciados', 'info');
    }

    // ============================================
    // MANEJO DE LISTAS Y CANALES
    // ============================================

    renderLists(lists) {
        try {
            const container = document.getElementById('listsContainer');
            container.innerHTML = '';
            
            if (lists.length === 0) {
                container.innerHTML = '<div class="empty-state">No se encontraron listas M3U</div>';
                return;
            }
            
            lists.forEach(list => {
                const listElement = document.createElement('div');
                listElement.className = 'list-item';
                listElement.innerHTML = `
                    <h3>${list.name}</h3>
                    <div class="list-info">
                        <span><i class="fas fa-tv"></i> ${list.count} canales</span>
                        <span><i class="fas fa-server"></i> ${list.server}</span>
                    </div>
                `;
                
                listElement.addEventListener('click', async () => {
                    try {
                        document.querySelectorAll('.list-item').forEach(item => {
                            item.classList.remove('active');
                        });
                        listElement.classList.add('active');
                        this.currentList = list.name;
                        this.config.currentServer = list.server.split(':')[0];
                        
                        await this.loadChannelsFromList(list.path);
                    } catch (error) {
                        this.addError('Error seleccionando lista', error);
                    }
                });
                
                container.appendChild(listElement);
            });
            
            document.getElementById('listCount').textContent = lists.length;
            
        } catch (error) {
            this.addError('Error renderizando listas', error);
        }
    }

    async loadChannelsFromList(listPath) {
        try {
            this.addSystemLog(`Cargando canales de: ${this.currentList}`, 'info');
            
            // Mostrar loading
            const container = document.getElementById('channelsContainer');
            container.innerHTML = '<div class="loading">Cargando canales...</div>';
            
            // Usar el archivo M3U que proporcionaste
            const exampleM3U = `#EXTM3U
#EXTINF:-1 tvg-id="La 1 HD" tvg-name="La 1 HD" tvg-logo="https://i.ibb.co/h1YdnLX2/LA1jpg.jpg" group-title="▆ ▇ TDT España ▇ ▆",La 1 HD
http://77.72.17.215:80/*/**/8284
#EXTINF:-1 tvg-id="La 1 HD" tvg-name="La 1 FHD" tvg-logo="https://i.ibb.co/h1YdnLX2/LA1jpg.jpg" group-title="▆ ▇ TDT España ▇ ▆",La 1 FHD
http://77.72.17.215:80/*/**/8285
#EXTINF:-1 tvg-id="La 2" tvg-name="La 2 SD" tvg-logo="https://i.ibb.co/WNPfqhW1/LA2.jpg" group-title="▆ ▇ TDT España ▇ ▆",La 2 SD
http://77.72.17.215:80/*/**/8286
#EXTINF:-1 tvg-id="La 2" tvg-name="La 2 HD" tvg-logo="https://i.ibb.co/WNPfqhW1/LA2.jpg" group-title="▆ ▇ TDT España ▇ ▆",La 2 HD
http://77.72.17.215:80/*/**/17283
#EXTINF:-1 tvg-id="La 2" tvg-name="La 2 FHD" tvg-logo="https://i.ibb.co/WNPfqhW1/LA2.jpg" group-title="▆ ▇ TDT España ▇ ▆",La 2 FHD
http://77.72.17.215:80/*/**/8288
#EXTINF:-1 tvg-id="Antena 3 HD" tvg-name="Antena 3 SD" tvg-logo="https://upload.wikimedia.org/wikipedia/commons/thumb/0/03/Antena_3.svg/120px-Antena_3.svg.png" group-title="▆ ▇ TDT España ▇ ▆",Antena 3 SD
http://77.72.17.215:80/*/**/8289
#EXTINF:-1 tvg-id="Antena 3 HD" tvg-name="Antena 3 HD" tvg-logo="https://upload.wikimedia.org/wikipedia/commons/thumb/0/03/Antena_3.svg/120px-Antena_3.svg.png" group-title="▆ ▇ TDT España ▇ ▆",Antena 3 HD
http://77.72.17.215:80/*/**/8290
#EXTINF:-1 tvg-id="Antena 3 HD" tvg-name="Antena 3 FHD" tvg-logo="https://upload.wikimedia.org/wikipedia/commons/thumb/0/03/Antena_3.svg/120px-Antena_3.svg.png" group-title="▆ ▇ TDT España ▇ ▆",Antena 3 FHD
http://77.72.17.215:80/*/**/8291
#EXTINF:-1 tvg-id="Cuatro" tvg-name="Cuatro SD" tvg-logo="https://upload.wikimedia.org/wikipedia/commons/thumb/c/ce/Cuatro.svg/120px-Cuatro.svg.png" group-title="▆ ▇ TDT España ▇ ▆",Cuatro SD
http://77.72.17.215:80/*/**/26
#EXTINF:-1 tvg-id="" tvg-name="Los tres mosqueteros: D'Artagnan (2023)" tvg-logo="https://image.tmdb.org/t/p/w600_and_h900_bestv2/dxQDJ8LhQQvkGbJmiB1i2gt38Ok.jpg" group-title="▆ ▇ Videoclub Peliculas ▇ ▆",Los tres mosqueteros: D'Artagnan (2023)
http://77.72.17.215:80/movie/*/**/43480.mkv
#EXTINF:-1 tvg-id="" tvg-name="Don Cochecito y los caballeros templarios (2023)" tvg-logo="https://image.tmdb.org/t/p/w600_and_h900_bestv2/9Ugq6JtYf5YyDzeGHSmGnLC7hng.jpg" group-title="▆ ▇ Videoclub Peliculas ▇ ▆",Don Cochecito y los caballeros templarios (2023)
http://77.72.17.215:80/movie/*/**/43461.mkv
#EXTINF:-1 tvg-id="" tvg-name="El caftán azul (2023)" tvg-logo="https://image.tmdb.org/t/p/w600_and_h900_bestv2/nvEIodsUKbE5wR7WTHJZifMIu1R.jpg" group-title="▆ ▇ Videoclub Peliculas ▇ ▆",El caftán azul (2023)
http://77.72.17.215:80/movie/*/**/43451.mkv
#EXTINF:-1 tvg-id="" tvg-name="Mari(dos) (2023)" tvg-logo="https://image.tmdb.org/t/p/w600_and_h900_bestv2/utC68GeR21AviTiosDBIVpqIp6N.jpg" group-title="▆ ▇ Videoclub Peliculas ▇ ▆",Mari(dos) (2023)
http://77.72.17.215:80/movie/*/**/43452.mkv`;
            
            const channels = await this.parseM3UContent(exampleM3U);
            this.renderChannels(channels);
            
        } catch (error) {
            this.addError('Error cargando canales', error);
            const container = document.getElementById('channelsContainer');
            container.innerHTML = '<div class="empty-state error">Error cargando canales</div>';
        }
    }

    async parseM3UContent(content) {
        try {
            const lines = content.split('\n');
            const channels = [];
            let currentChannel = null;
            
            for (let i = 0; i < lines.length; i++) {
                const line = lines[i].trim();
                
                if (!line) continue;
                
                if (line.startsWith('#EXTINF:')) {
                    currentChannel = {
                        id: channels.length + 1,
                        rawLine: line,
                        name: this.extractChannelName(line),
                        group: this.extractGroupTitle(line),
                        quality: this.extractQuality(line),
                        logo: this.extractLogo(line),
                        url: '',
                        originalUrl: '',
                        parsed: false,
                        error: null
                    };
                    
                    // Buscar la siguiente línea que sea URL
                    for (let j = i + 1; j < lines.length; j++) {
                        const nextLine = lines[j].trim();
                        if (nextLine && !nextLine.startsWith('#')) {
                            currentChannel.originalUrl = nextLine;
                            const parsed = this.parseChannelUrl(nextLine);
                            currentChannel.url = parsed.url;
                            currentChannel.parsed = parsed.success;
                            currentChannel.error = parsed.error;
                            currentChannel.credentials = parsed.credentials;
                            currentChannel.channelId = parsed.channelId;
                            currentChannel.server = parsed.baseUrl;
                            break;
                        }
                    }
                    
                    channels.push(currentChannel);
                    currentChannel = null;
                }
            }
            
            this.addSystemLog(`Parseados ${channels.length} canales del archivo M3U`, 'success');
            return channels;
            
        } catch (error) {
            throw new Error(`Error parseando M3U: ${error.message}`);
        }
    }

    parseChannelUrl(url) {
        try {
            // URL esperada: http://77.72.17.215:80/*/**/8284
            // Convertir a: http://77.72.17.215:80/USUARIO/PASSWORD/8284
            
            const urlPattern = /^(https?:\/\/[^\/]+)\/\*\/*\*\*\/(\d+)(\.\w+)?$/;
            const match = url.match(urlPattern);
            
            if (!match) {
                return {
                    success: false,
                    error: 'Formato de URL inválido',
                    url: url,
                    credentials: null,
                    channelId: null,
                    baseUrl: null
                };
            }
            
            const [, baseUrl, channelId, extension] = match;
            
            return {
                success: true,
                error: null,
                url: url, // Mantener la URL con marcadores
                originalUrl: url,
                credentials: null, // Se llenará con getRandomCredentials
                channelId: parseInt(channelId),
                baseUrl: baseUrl,
                extension: extension || ''
            };
            
        } catch (error) {
            return {
                success: false,
                error: `Error parseando URL: ${error.message}`,
                url: url,
                credentials: null,
                channelId: null,
                baseUrl: null
            };
        }
    }

    extractChannelName(line) {
        try {
            const match = line.match(/,(.+)$/);
            return match ? match[1].trim() : 'Canal desconocido';
        } catch (error) {
            return 'Error extrayendo nombre';
        }
    }

    extractGroupTitle(line) {
        try {
            const match = line.match(/group-title="([^"]+)"/);
            return match ? match[1].trim() : 'Sin categoría';
        } catch (error) {
            return 'Error extrayendo grupo';
        }
    }

    extractQuality(line) {
        try {
            const name = this.extractChannelName(line);
            if (name.includes('FHD')) return 'FHD';
            if (name.includes('HD')) return 'HD';
            if (name.includes('SD')) return 'SD';
            if (name.includes('4K')) return '4K';
            return 'Unknown';
        } catch (error) {
            return 'Unknown';
        }
    }

    extractLogo(line) {
        try {
            const match = line.match(/tvg-logo="([^"]+)"/);
            return match ? match[1] : '';
        } catch (error) {
            return '';
        }
    }

    renderChannels(channels) {
        try {
            const container = document.getElementById('channelsContainer');
            container.innerHTML = '';
            
            if (channels.length === 0) {
                container.innerHTML = '<div class="empty-state">No se encontraron canales en esta lista</div>';
                return;
            }
            
            // Agrupar canales por categoría
            const groups = {};
            let errorCount = 0;
            
            channels.forEach(channel => {
                if (!groups[channel.group]) {
                    groups[channel.group] = [];
                }
                groups[channel.group].push(channel);
                
                if (channel.error) errorCount++;
            });
            
            // Renderizar grupos
            Object.keys(groups).forEach(groupName => {
                const groupContainer = document.createElement('div');
                groupContainer.className = 'channel-group';
                
                const groupHeader = document.createElement('div');
                groupHeader.className = 'group-header';
                groupHeader.innerHTML = `
                    <h3><i class="fas fa-folder"></i> ${groupName}</h3>
                    <span class="group-count">${groups[groupName].length}</span>
                `;
                
                const groupContent = document.createElement('div');
                groupContent.className = 'group-content';
                groupContent.style.display = 'none';
                
                // Ordenar canales por nombre
                groups[groupName].sort((a, b) => a.name.localeCompare(b.name));
                
                groups[groupName].forEach(channel => {
                    const channelElement = document.createElement('div');
                    channelElement.className = `channel-item ${channel.error ? 'error' : ''}`;
                    channelElement.innerHTML = `
                        <div class="channel-info">
                            <div class="channel-name">${channel.name}</div>
                            <div class="channel-meta">
                                <span class="channel-quality ${channel.quality.toLowerCase()}">${channel.quality}</span>
                                <span class="channel-id">ID: ${channel.channelId || 'N/A'}</span>
                            </div>
                        </div>
                        ${channel.error ? '<i class="fas fa-exclamation-triangle error-icon" title="Error en parseo"></i>' : ''}
                    `;
                    
                    channelElement.addEventListener('click', () => {
                        try {
                            document.querySelectorAll('.channel-item').forEach(item => {
                                item.classList.remove('active');
                            });
                            channelElement.classList.add('active');
                            this.selectChannel(channel);
                        } catch (error) {
                            this.addError('Error seleccionando canal', error);
                        }
                    });
                    
                    groupContent.appendChild(channelElement);
                });
                
                groupHeader.addEventListener('click', () => {
                    const isHidden = groupContent.style.display === 'none';
                    groupContent.style.display = isHidden ? 'block' : 'none';
                    groupHeader.querySelector('i').className = 
                        isHidden ? 'fas fa-folder-open' : 'fas fa-folder';
                });
                
                groupContainer.appendChild(groupHeader);
                groupContainer.appendChild(groupContent);
                container.appendChild(groupContainer);
            });
            
            this.updateChannelCount(channels.length);
            
            if (errorCount > 0) {
                this.addSystemLog(`${errorCount} canales tienen errores de parseo`, 'warning');
            }
            
        } catch (error) {
            this.addError('Error renderizando canales', error);
        }
    }

    selectChannel(channel) {
        try {
            this.currentChannel = channel;
            this.updateChannelDisplay(channel);
            document.getElementById('playChannel').disabled = false;
            
            this.addSystemLog(`Canal seleccionado: ${channel.name} (ID: ${channel.channelId})`, 'info');
            
            // Actualizar información de depuración
            this.updateDebugInfo();
            
        } catch (error) {
            this.addError('Error seleccionando canal', error);
        }
    }

    // ============================================
    // GESTIÓN DE CREDENCIALES
    // ============================================

    getRandomCredentials() {
        try {
            // Filtrar usuarios disponibles (no bloqueados y del servidor correcto si es posible)
            const available = this.availableUsers.filter(user => 
                !user.blocked && 
                (!this.currentChannel?.server || user.server === this.currentChannel.server.split(':')[0])
            );
            
            if (available.length === 0) {
                // Si no hay usuarios del servidor específico, usar cualquier disponible
                const anyAvailable = this.availableUsers.filter(user => !user.blocked);
                if (anyAvailable.length === 0) {
                    // Resetear pool si todos están usados
                    if (this.usedUsers.length > 0) {
                        this.addSystemLog('Todos los usuarios usados, reseteando pool...', 'warning');
                        this.availableUsers = [...this.users.filter(u => !u.blocked)];
                        this.usedUsers = [];
                        
                        // Intentar de nuevo
                        const retryAvailable = this.availableUsers.filter(user => !user.blocked);
                        if (retryAvailable.length === 0) {
                            throw new Error('No hay usuarios disponibles en el pool');
                        }
                        available.push(...retryAvailable);
                    } else {
                        throw new Error('No hay usuarios disponibles en el pool');
                    }
                } else {
                    available.push(...anyAvailable);
                }
            }
            
            const randomIndex = Math.floor(Math.random() * available.length);
            const credentials = available[randomIndex];
            
            // Mover a usados
            const availableIndex = this.availableUsers.findIndex(u => u.id === credentials.id);
            if (availableIndex !== -1) {
                this.availableUsers.splice(availableIndex, 1);
            }
            this.usedUsers.push(credentials);
            
            credentials.lastUsed = new Date();
            credentials.status = 'used';
            
            this.updateCredentialsDisplay();
            this.renderCredentialsList();
            
            return {
                username: credentials.username,
                password: credentials.password,
                userObject: credentials
            };
            
        } catch (error) {
            this.addError('Error obteniendo credenciales aleatorias', error);
            return null;
        }
    }

    markCredentialsAsSuccessful(credentials) {
        try {
            const user = this.users.find(u => u.username === credentials.username);
            if (user) {
                user.successCount++;
                user.status = 'available';
                user.lastUsed = new Date();
                user.lastError = null;
                user.failureCount = 0; // Reset fallos en éxito
                
                // Mover de vuelta a disponibles si está en usados
                const usedIndex = this.usedUsers.findIndex(u => u.username === credentials.username);
                if (usedIndex !== -1) {
                    this.usedUsers.splice(usedIndex, 1);
                    this.availableUsers.push(user);
                }
            }
        } catch (error) {
            this.addError('Error actualizando estadísticas de credenciales', error);
        }
    }

    markCredentialsAsFailed(credentials, error) {
        try {
            const user = this.users.find(u => u.username === credentials.username);
            if (user) {
                user.failureCount++;
                user.lastError = error?.message || 'Error desconocido';
                user.lastUsed = new Date();
                
                // Bloquear usuario después de 3 fallos consecutivos
                if (user.failureCount >= 3) {
                    this.markCredentialsAsBlocked(credentials);
                }
            }
        } catch (error) {
            this.addError('Error registrando fallo de credenciales', error);
        }
    }

    markCredentialsAsBlocked(credentials) {
        try {
            const user = this.users.find(u => u.username === credentials.username);
            if (user && !user.blocked) {
                user.blocked = true;
                user.status = 'blocked';
                this.blockedUsers.push(user);
                
                // Remover de arrays
                this.availableUsers = this.availableUsers.filter(u => u.username !== credentials.username);
                this.usedUsers = this.usedUsers.filter(u => u.username !== credentials.username);
                
                this.addSystemLog(`Usuario ${credentials.username} bloqueado por múltiples fallos`, 'warning');
                this.updateErrorCount();
                this.renderCredentialsList();
            }
        } catch (error) {
            this.addError('Error bloqueando credenciales', error);
        }
    }

    unblockAllUsers() {
        try {
            this.blockedUsers.forEach(user => {
                user.blocked = false;
                user.status = 'available';
                user.failureCount = 0;
                user.lastError = null;
                this.availableUsers.push(user);
            });
            
            this.blockedUsers = [];
            this.addSystemLog('Todos los usuarios desbloqueados', 'success');
            this.renderCredentialsList();
            
        } catch (error) {
            this.addError('Error desbloqueando usuarios', error);
        }
    }

    renderCredentialsList() {
        try {
            const container = document.getElementById('credentialsList');
            if (!container) return;
            
            container.innerHTML = '';
            
            // Mostrar estadísticas
            const stats = document.createElement('div');
            stats.className = 'credentials-stats';
            stats.innerHTML = `
                <div class="stat-row">
                    <span class="stat-label">Total:</span>
                    <span class="stat-value">${this.users.length}</span>
                </div>
                <div class="stat-row">
                    <span class="stat-label">Disponibles:</span>
                    <span class="stat-value">${this.availableUsers.length}</span>
                </div>
                <div class="stat-row">
                    <span class="stat-label">En uso:</span>
                    <span class="stat-value">${this.usedUsers.length}</span>
                </div>
                <div class="stat-row">
                    <span class="stat-label">Bloqueados:</span>
                    <span class="stat-value">${this.blockedUsers.length}</span>
                </div>
            `;
            container.appendChild(stats);
            
            // Mostrar usuarios (limitado a 20 para rendimiento)
            const displayUsers = [...this.availableUsers.slice(0, 10), ...this.usedUsers.slice(0, 5), ...this.blockedUsers.slice(0, 5)];
            
            if (displayUsers.length === 0) {
                container.innerHTML = '<div class="empty-state">No hay credenciales disponibles</div>';
                return;
            }
            
            displayUsers.forEach(user => {
                const credElement = document.createElement('div');
                credElement.className = 'credential-item';
                credElement.innerHTML = `
                    <div class="credential-info">
                        <span class="credential-user">${user.username}</span>
                        <div class="credential-details">
                            <span class="credential-server">${user.server}</span>
                            <span class="credential-status ${user.status}">
                                ${user.status === 'available' ? 'Disponible' : 
                                  user.status === 'used' ? 'En uso' : 
                                  user.status === 'blocked' ? 'Bloqueado' : 'Desconocido'}
                            </span>
                        </div>
                    </div>
                    <div class="credential-stats">
                        <span class="stat-success" title="Éxitos">✓${user.successCount}</span>
                        <span class="stat-failure" title="Fallos">✗${user.failureCount}</span>
                    </div>
                `;
                
                container.appendChild(credElement);
            });
            
            // Mostrar mensaje si hay más usuarios
            if (this.users.length > displayUsers.length) {
                const moreElement = document.createElement('div');
                moreElement.className = 'credential-more';
                moreElement.textContent = `... y ${this.users.length - displayUsers.length} más`;
                container.appendChild(moreElement);
            }
            
        } catch (error) {
            this.addError('Error renderizando lista de credenciales', error);
        }
    }

    // ============================================
    // REPRODUCCIÓN DE CANALES
    // ============================================

    async playChannel() {
        try {
            if (!this.currentChannel) {
                throw new Error('No hay canal seleccionado');
            }
            
            if (this.isPlaying) {
                await this.stopChannel();
            }
            
            this.addSystemLog(`Iniciando reproducción: ${this.currentChannel.name}`, 'info');
            
            // Reset contadores
            this.retryCount = 0;
            this.connectionAttempts++;
            this.isPlaying = true;
            this.isBuffering = true;
            
            // Actualizar UI
            this.updateStatus('Conectando...', 'connecting');
            this.updateConnectionStatus('Conectando...', 'connecting');
            document.getElementById('playChannel').disabled = true;
            document.getElementById('stopChannel').disabled = false;
            
            // Mostrar indicador de carga
            this.showLoadingIndicator();
            
            // Iniciar proceso de conexión
            await this.startConnectionProcess();
            
        } catch (error) {
            this.addError('Error iniciando reproducción', error);
            this.stopChannel();
        }
    }

    async startConnectionProcess() {
        try {
            // 1. Obtener credenciales aleatorias
            this.currentCredentials = this.getRandomCredentials();
            
            if (!this.currentCredentials) {
                throw new Error('No se pudieron obtener credenciales');
            }
            
            this.addSystemLog(`Usando credenciales: ${this.currentCredentials.username}`, 'info');
            
            // 2. Construir URL final
            const finalUrl = this.buildChannelUrl(
                this.currentChannel.url,
                this.currentCredentials
            );
            
            if (!finalUrl) {
                throw new Error('URL inválida generada');
            }
            
            this.currentStreamUrl = finalUrl;
            
            // 3. Actualizar información en UI
            this.updateCredentialsDisplay();
            this.updateDebugInfo();
            
            // 4. Probar conexión
            const success = await this.testConnection(finalUrl);
            
            if (success) {
                // 5. Iniciar reproducción real
                await this.startRealPlayback(finalUrl);
            } else {
                // 6. Reintentar con otras credenciales
                this.retryConnection();
            }
            
        } catch (error) {
            this.addError('Error en proceso de conexión', error);
            this.retryConnection();
        }
    }

    buildChannelUrl(templateUrl, credentials) {
        try {
            if (!templateUrl || !credentials) {
                throw new Error('URL template o credenciales inválidas');
            }
            
            const { username, password } = credentials;
            
            // Reemplazar marcadores en la URL
            let finalUrl = templateUrl.replace('*', username);
            finalUrl = finalUrl.replace('**', password);
            
            // Para depuración: mostrar URL segura (sin contraseña)
            const safeUrl = finalUrl.replace(new RegExp(`${password}`, 'g'), '***');
            this.addSystemLog(`URL generada: ${safeUrl}`, 'info');
            
            return finalUrl;
            
        } catch (error) {
            this.addError('Error construyendo URL del canal', error);
            return null;
        }
    }

    async testConnection(url) {
        return new Promise((resolve) => {
            try {
                this.addSystemLog('Probando conexión con el servidor...', 'info');
                
                const testStartTime = Date.now();
                const testVideo = document.createElement('video');
                testVideo.style.display = 'none';
                testVideo.preload = 'auto';
                testVideo.muted = true;
                testVideo.playsInline = true;
                
                let timeoutId;
                let hasResolved = false;
                
                const cleanup = () => {
                    if (timeoutId) clearTimeout(timeoutId);
                    testVideo.remove();
                    this.isTestingConnection = false;
                };
                
                // Timeout de conexión
                timeoutId = setTimeout(() => {
                    if (!hasResolved) {
                        cleanup();
                        this.addSystemLog('Timeout en prueba de conexión', 'warning');
                        resolve(false);
                    }
                }, this.config.connectionTimeout);
                
                // Eventos del video de prueba
                testVideo.addEventListener('loadeddata', () => {
                    if (!hasResolved) {
                        hasResolved = true;
                        const latency = Date.now() - testStartTime;
                        cleanup();
                        this.addSystemLog(`Conexión exitosa! Latencia: ${latency}ms`, 'success');
                        this.updateLatency(latency);
                        resolve(true);
                    }
                });
                
                testVideo.addEventListener('error', (e) => {
                    if (!hasResolved) {
                        hasResolved = true;
                        cleanup();
                        const errorMsg = this.getVideoError(e.target.error);
                        this.addSystemLog(`Error en prueba: ${errorMsg}`, 'error');
                        resolve(false);
                    }
                });
                
                testVideo.addEventListener('stalled', () => {
                    if (!hasResolved) {
                        hasResolved = true;
                        cleanup();
                        this.addSystemLog('Stream se detuvo durante la prueba', 'warning');
                        resolve(false);
                    }
                });
                
                // Iniciar prueba
                this.isTestingConnection = true;
                testVideo.src = url;
                testVideo.load();
                
            } catch (error) {
                this.addError('Error en prueba de conexión', error);
                this.isTestingConnection = false;
                resolve(false);
            }
        });
    }

    getVideoError(error) {
        if (!error) return 'Error desconocido';
        
        switch(error.code) {
            case MediaError.MEDIA_ERR_ABORTED:
                return 'Reproducción cancelada';
            case MediaError.MEDIA_ERR_NETWORK:
                return 'Error de red';
            case MediaError.MEDIA_ERR_DECODE:
                return 'Error decodificando video';
            case MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED:
                return 'Formato no soportado';
            default:
                return `Error ${error.code}: ${error.message}`;
        }
    }

    async startRealPlayback(url) {
        try {
            this.addSystemLog('Iniciando reproducción REAL del stream...', 'info');
            
            // 1. Detener reproducción anterior si existe
            this.stopRealPlayback();
            
            // 2. Crear elemento de video
            await this.createVideoPlayer();
            
            // 3. Determinar método de reproducción
            const isHls = url.includes('.m3u8') || 
                         url.includes('/hls/') || 
                         (this.config.preferHls && this.supportsHls);
            
            // 4. Iniciar reproducción
            if (isHls && typeof Hls !== 'undefined') {
                await this.playWithHLS(url);
            } else {
                await this.playNative(url);
            }
            
            // 5. Actualizar estado
            this.isBuffering = false;
            this.successfulConnections++;
            this.lastConnectionTime = new Date();
            
            // 6. Marcar credenciales como exitosas
            if (this.currentCredentials) {
                this.markCredentialsAsSuccessful(this.currentCredentials);
            }
            
            // 7. Actualizar UI
            this.updateStatus('Reproduciendo', 'connected');
            this.updateConnectionStatus('Conectado', 'connected');
            this.hideLoadingIndicator();
            
            this.addSystemLog('Reproducción iniciada exitosamente!', 'success');
            
            // 8. Iniciar monitoreo de salud
            this.startHealthMonitoring();
            
        } catch (error) {
            this.addError('Error iniciando reproducción real', error);
            this.connectionFailure();
        }
    }

    async createVideoPlayer() {
        try {
            // Ocultar placeholder
            const placeholder = document.getElementById('playerPlaceholder');
            if (placeholder) {
                placeholder.style.display = 'none';
            }
            
            // Mostrar wrapper de video
            const videoWrapper = document.getElementById('videoWrapper');
            if (videoWrapper) {
                videoWrapper.style.display = 'block';
            }
            
            // Crear elemento de video si no existe
            if (!this.videoPlayer) {
                this.videoPlayer = document.createElement('video');
                this.videoPlayer.id = 'streamPlayer';
                this.videoPlayer.className = 'stream-player';
                this.videoPlayer.controls = true;
                this.videoPlayer.playsInline = true;
                this.videoPlayer.preload = 'auto';
                this.videoPlayer.style.width = '100%';
                this.videoPlayer.style.height = '100%';
                this.videoPlayer.style.objectFit = 'contain';
                
                // Configurar eventos del video
                this.setupVideoEvents();
                
                // Agregar al DOM
                if (videoWrapper) {
                    videoWrapper.innerHTML = '';
                    videoWrapper.appendChild(this.videoPlayer);
                }
                
                this.addSystemLog('Reproductor de video HTML5 creado', 'info');
            }
            
            // Aplicar configuración de mute
            if (this.config.muteOnStart) {
                this.videoPlayer.muted = true;
            }
            
        } catch (error) {
            throw new Error(`Error creando reproductor: ${error.message}`);
        }
    }

    setupVideoEvents() {
        if (!this.videoPlayer) return;
        
        this.videoPlayer.addEventListener('playing', () => {
            this.isBuffering = false;
            this.addSystemLog('Video reproduciéndose', 'success');
            this.updateConnectionStatus('Reproduciendo', 'connected');
        });
        
        this.videoPlayer.addEventListener('waiting', () => {
            this.isBuffering = true;
            this.addSystemLog('Video buffering...', 'warning');
            this.updateConnectionStatus('Buffering...', 'connecting');
        });
        
        this.videoPlayer.addEventListener('canplay', () => {
            this.isBuffering = false;
        });
        
        this.videoPlayer.addEventListener('error', (e) => {
            const error = this.videoPlayer.error;
            const errorMsg = this.getVideoError(error);
            this.addError(`Error en video player: ${errorMsg}`, e);
            this.connectionFailure();
        });
        
        this.videoPlayer.addEventListener('ended', () => {
            this.addSystemLog('Stream finalizado', 'info');
            this.stopChannel();
        });
        
        this.videoPlayer.addEventListener('volumechange', () => {
            if (this.videoPlayer.muted && !this.config.muteOnStart) {
                this.config.muteOnStart = true;
            } else if (!this.videoPlayer.muted && this.config.muteOnStart) {
                this.config.muteOnStart = false;
            }
        });
    }

    async playWithHLS(url) {
        return new Promise((resolve, reject) => {
            try {
                this.addSystemLog('Usando HLS.js para reproducción', 'info');
                
                // Destruir instancia HLS anterior si existe
                if (this.hls) {
                    this.hls.destroy();
                    this.hls = null;
                }
                
                // Crear nueva instancia HLS
                this.hls = new Hls({
                    enableWorker: true,
                    lowLatencyMode: true,
                    maxBufferLength: 30,
                    maxMaxBufferLength: 600
                });
                
                // Conectar HLS al elemento de video
                this.hls.attachMedia(this.videoPlayer);
                
                // Configurar eventos HLS
                this.hls.on(Hls.Events.MEDIA_ATTACHED, () => {
                    this.addSystemLog('HLS: Media attached', 'info');
                    this.hls.loadSource(url);
                });
                
                this.hls.on(Hls.Events.MANIFEST_PARSED, (event, data) => {
                    this.addSystemLog(`HLS: Manifest parsed, ${data.levels.length} niveles de calidad`, 'success');
                    this.videoPlayer.play().then(resolve).catch(reject);
                });
                
                this.hls.on(Hls.Events.ERROR, (event, data) => {
                    if (data.fatal) {
                        switch(data.type) {
                            case Hls.ErrorTypes.NETWORK_ERROR:
                                this.addSystemLog('HLS: Error de red, intentando recuperar...', 'error');
                                this.hls.startLoad();
                                break;
                            case Hls.ErrorTypes.MEDIA_ERROR:
                                this.addSystemLog('HLS: Error de media, intentando recuperar...', 'error');
                                this.hls.recoverMediaError();
                                break;
                            default:
                                this.addSystemLog('HLS: Error fatal, no se puede recuperar', 'error');
                                this.hls.destroy();
                                reject(new Error('HLS fatal error'));
                                break;
                        }
                    }
                });
                
            } catch (error) {
                reject(error);
            }
        });
    }

    async playNative(url) {
        try {
            this.addSystemLog('Usando reproducción nativa del navegador', 'info');
            
            this.videoPlayer.src = url;
            await this.videoPlayer.play();
            
        } catch (error) {
            throw error;
        }
    }

    connectionFailure() {
        try {
            this.failedConnections++;
            this.retryCount++;
            
            // Actualizar estadísticas de credenciales
            if (this.currentCredentials) {
                this.markCredentialsAsFailed(this.currentCredentials, new Error('Conexión fallida'));
            }
            
            // Actualizar UI
            this.updateRetryCount();
            this.updateConnectionStatus(`Falló (${this.retryCount}/${this.config.maxRetries})`, 'error');
            
            this.addSystemLog(`Conexión fallida. Intento ${this.retryCount}/${this.config.maxRetries}`, 'warning');
            
            // Decidir qué hacer
            if (this.retryCount < this.config.maxRetries) {
                this.retryConnection();
            } else {
                this.maxRetriesReached();
            }
            
        } catch (error) {
            this.addError('Error en manejo de fallo de conexión', error);
        }
    }

    retryConnection() {
        try {
            this.addSystemLog(`Reintentando conexión en ${this.config.retryDelay/1000} segundos...`, 'info');
            
            // Limpiar timeout anterior
            if (this.connectionTimeoutId) {
                clearTimeout(this.connectionTimeoutId);
            }
            
            // Programar reintento
            this.connectionTimeoutId = setTimeout(() => {
                this.startConnectionProcess();
            }, this.config.retryDelay);
            
        } catch (error) {
            this.addError('Error programando reintento', error);
        }
    }

    maxRetriesReached() {
        this.addSystemLog('MÁXIMO DE INTENTOS ALCANZADO', 'error');
        this.addErrorLog('Máximo de intentos de conexión alcanzado', {
            channel: this.currentChannel?.name,
            retries: this.retryCount,
            credentialsUsed: this.usedUsers.map(u => u.username)
        });
        
        this.updateConnectionStatus('Máximo intentos', 'error');
        this.stopChannel();
    }

    startHealthMonitoring() {
        // Limpiar intervalo anterior
        if (this.healthCheckInterval) {
            clearInterval(this.healthCheckInterval);
        }
        
        // Verificar salud del stream cada 5 segundos
        this.healthCheckInterval = setInterval(() => {
            if (this.isPlaying && this.videoPlayer) {
                this.checkStreamHealth();
            }
        }, 5000);
    }

    checkStreamHealth() {
        if (!this.videoPlayer || !this.isPlaying) return;
        
        // Verificar si el video está congelado
        const currentTime = this.videoPlayer.currentTime;
        const isPaused = this.videoPlayer.paused;
        const isEnded = this.videoPlayer.ended;
        
        // Si está pausado pero debería estar reproduciéndose
        if (isPaused && !isEnded && this.isPlaying) {
            this.addSystemLog('Stream congelado, reintentando...', 'warning');
            this.retryConnection();
            return;
        }
        
        // Verificar buffering prolongado
        if (this.isBuffering && Date.now() - this.lastConnectionTime > 30000) {
            this.addSystemLog('Buffering prolongado, probando otras credenciales...', 'warning');
            this.retryConnection();
        }
    }

    // ============================================
    // DETENCIÓN Y LIMPIEZA
    // ============================================

    async stopChannel() {
        try {
            this.isPlaying = false;
            this.isBuffering = false;
            
            // Limpiar timeouts e intervalos
            if (this.connectionTimeoutId) {
                clearTimeout(this.connectionTimeoutId);
                this.connectionTimeoutId = null;
            }
            
            if (this.connectionCheckInterval) {
                clearInterval(this.connectionCheckInterval);
                this.connectionCheckInterval = null;
            }
            
            if (this.healthCheckInterval) {
                clearInterval(this.healthCheckInterval);
                this.healthCheckInterval = null;
            }
            
            // Detener HLS si está activo
            if (this.hls) {
                this.hls.destroy();
                this.hls = null;
            }
            
            // Detener reproducción de video
            this.stopRealPlayback();
            
            // Ocultar indicador de carga
            this.hideLoadingIndicator();
            
            // Actualizar UI
            this.updateStatus('Detenido', 'connected');
            this.updateConnectionStatus('Detenido', 'disconnected');
            document.getElementById('playChannel').disabled = false;
            document.getElementById('stopChannel').disabled = true;
            
            this.addSystemLog('Reproducción detenida', 'info');
            
        } catch (error) {
            this.addError('Error deteniendo reproducción', error);
        }
    }

    stopRealPlayback() {
        try {
            if (this.videoPlayer) {
                this.videoPlayer.pause();
                this.videoPlayer.src = '';
                this.videoPlayer.load();
                
                // Ocultar reproductor
                const videoWrapper = document.getElementById('videoWrapper');
                if (videoWrapper) {
                    videoWrapper.style.display = 'none';
                }
                
                // Mostrar placeholder
                const placeholder = document.getElementById('playerPlaceholder');
                if (placeholder) {
                    placeholder.style.display = 'flex';
                }
            }
            
            this.currentStreamUrl = null;
            
        } catch (error) {
            this.addError('Error deteniendo reproducción real', error);
        }
    }

    // ============================================
    // INTERFAZ DE USUARIO
    // ============================================

    updateUI() {
        this.updateUserCount();
        this.updateChannelCount(0);
        this.updateErrorCount();
        this.updateStats();
        this.updateDebugInfo();
    }

    updateChannelDisplay(channel) {
        try {
            document.getElementById('currentChannel').textContent = channel.name;
            document.getElementById('currentQuality').textContent = channel.quality;
            document.getElementById('currentGroup').textContent = channel.group;
            document.getElementById('lastChange').textContent = new Date().toLocaleTimeString();
            
            // Actualizar información de depuración
            document.getElementById('debugChannel').textContent = channel.name;
            document.getElementById('debugUrl').textContent = channel.url || '-';
            
        } catch (error) {
            this.addError('Error actualizando display del canal', error);
        }
    }

    updateCredentialsDisplay() {
        try {
            if (this.currentCredentials) {
                const passwordDisplay = this.config.showPasswords ? 
                    this.currentCredentials.password : '••••••';
                
                document.getElementById('currentUser').textContent = this.currentCredentials.username;
                document.getElementById('currentPassword').textContent = passwordDisplay;
                
                // Actualizar depuración
                document.getElementById('debugUser').textContent = this.currentCredentials.username;
            } else {
                document.getElementById('currentUser').textContent = '-';
                document.getElementById('currentPassword').textContent = '••••••';
                document.getElementById('debugUser').textContent = 'Ninguno';
            }
        } catch (error) {
            this.addError('Error actualizando display de credenciales', error);
        }
    }

    updateConnectionStatus(text, status) {
        try {
            const element = document.getElementById('connectionStatus');
            if (element) {
                element.textContent = text;
                element.className = `status-badge ${status}`;
            }
        } catch (error) {
            this.addError('Error actualizando estado de conexión', error);
        }
    }

    updateStatus(text, status) {
        try {
            document.getElementById('statusText').textContent = text;
            const indicator = document.getElementById('statusIndicator');
            if (indicator) {
                indicator.className = 'status-indicator ' + status;
            }
        } catch (error) {
            this.addError('Error actualizando estado del sistema', error);
        }
    }

    updateRetryCount() {
        document.getElementById('retryCount').textContent = this.retryCount;
    }

    updateLatency(latency) {
        if (latency) {
            document.getElementById('latency').textContent = `${latency}ms`;
            document.getElementById('quickLatency').textContent = `${latency}ms`;
        }
    }

    updateUptime() {
        const uptime = Date.now() - this.uptimeStart;
        const hours = Math.floor(uptime / 3600000);
        const minutes = Math.floor((uptime % 3600000) / 60000);
        const seconds = Math.floor((uptime % 60000) / 1000);
        
        // Crear elemento si no existe
        let uptimeElement = document.querySelector('#uptime');
        if (!uptimeElement) {
            uptimeElement = document.createElement('span');
            uptimeElement.id = 'uptime';
            const footerInfo = document.querySelector('.footer-info');
            if (footerInfo) {
                const serverInfo = footerInfo.querySelector('.server-info');
                if (serverInfo) {
                    serverInfo.appendChild(document.createTextNode(' • '));
                    serverInfo.appendChild(uptimeElement);
                }
            }
        }
        
        uptimeElement.textContent = `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }

    updateUserCount() {
        document.getElementById('userCount').textContent = this.users.length;
        document.getElementById('availableUsers').textContent = this.availableUsers.length;
    }

    updateChannelCount(count) {
        document.getElementById('channelCount').textContent = count;
        document.getElementById('totalChannels').textContent = count;
    }

    updateErrorCount() {
        const count = this.errorLogs.length;
        document.getElementById('errorCount').textContent = count;
        document.getElementById('totalErrors').textContent = count;
        
        // Errores recientes (última hora)
        const recentErrors = this.errorLogs.filter(e => 
            Date.now() - new Date(e.timestamp) < 3600000
        ).length;
        document.getElementById('recentErrors').textContent = recentErrors;
        
        // Usuarios bloqueados
        document.getElementById('blockedUsers').textContent = this.blockedUsers.length;
        
        // Tasa de error
        const total = this.successfulConnections + this.failedConnections;
        const errorRate = total > 0 ? Math.round((this.failedConnections / total) * 100) : 0;
        document.getElementById('errorRate').textContent = `${errorRate}%`;
    }

    updateStats() {
        try {
            const total = this.successfulConnections + this.failedConnections;
            const successRate = total > 0 ? Math.round((this.successfulConnections / total) * 100) : 0;
            
            // Actualizar en footer
            document.getElementById('successRate').textContent = `${successRate}%`;
            
            // Actualizar servidor status
            const serverStatus = document.getElementById('serverStatus');
            if (serverStatus) {
                serverStatus.textContent = this.isPlaying ? 'Reproduciendo' : 'Online';
                serverStatus.className = `server-status ${this.isPlaying ? 'connected' : ''}`;
            }
            
        } catch (error) {
            this.addError('Error actualizando estadísticas', error);
        }
    }

    updateDebugInfo() {
        try {
            document.getElementById('debugPlaying').textContent = this.isPlaying ? 'Sí' : 'No';
            document.getElementById('debugChannel').textContent = this.currentChannel?.name || 'Ninguno';
            document.getElementById('debugUser').textContent = this.currentCredentials?.username || 'Ninguno';
            document.getElementById('debugUrl').textContent = this.currentStreamUrl ? 
                this.currentStreamUrl.replace(/\/\/(.*?):/, '//***:') : '-';
            
            // Información técnica
            const techInfo = document.getElementById('techInfo');
            if (techInfo) {
                techInfo.innerHTML = `
                    Navegador: ${navigator.userAgent.split(' ')[0]}<br>
                    HLS Support: ${this.supportsHls ? 'Sí' : 'No'}<br>
                    HLS.js: ${typeof Hls !== 'undefined' ? 'Cargado' : 'No cargado'}<br>
                    Online: ${navigator.onLine ? 'Sí' : 'No'}<br>
                    Video Element: ${this.videoPlayer ? 'Creado' : 'No creado'}
                `;
            }
            
        } catch (error) {
            this.addError('Error actualizando información de depuración', error);
        }
    }

    showLoadingIndicator() {
        const indicator = document.getElementById('loadingIndicator');
        if (indicator) {
            indicator.style.display = 'block';
        }
    }

    hideLoadingIndicator() {
        const indicator = document.getElementById('loadingIndicator');
        if (indicator) {
            indicator.style.display = 'none';
        }
    }

    // ============================================
    // SISTEMA DE LOGS
    // ============================================

    addSystemLog(message, type = 'info') {
        try {
            const timestamp = new Date();
            const log = {
                timestamp,
                type,
                message,
                source: 'system'
            };
            
            this.systemLogs.push(log);
            this.renderSystemLog(log);
            
            // Auto-scroll si está habilitado
            if (this.config.autoScrollLogs) {
                const logsContent = document.getElementById('systemLogs');
                if (logsContent) {
                    setTimeout(() => {
                        logsContent.scrollTop = logsContent.scrollHeight;
                    }, 100);
                }
            }
            
            // Mantener máximo 1000 logs
            if (this.systemLogs.length > 1000) {
                this.systemLogs.shift();
                this.cleanupSystemLogs();
            }
            
        } catch (error) {
            console.error('Error agregando log del sistema:', error);
        }
    }

    addError(message, error, context = {}) {
        try {
            const timestamp = new Date();
            const errorLog = {
                timestamp,
                type: 'ERROR',
                message,
                error: error?.message || error,
                stack: error?.stack,
                context: {
                    ...context,
                    channel: this.currentChannel?.name,
                    credentials: this.currentCredentials?.username,
                    retryCount: this.retryCount,
                    url: this.currentStreamUrl ? this.currentStreamUrl.replace(/\/\/(.*?):/, '//***:') : null
                }
            };
            
            this.errorLogs.push(errorLog);
            this.updateErrorCount();
            this.renderErrorLog(errorLog);
            
            // También agregar al sistema logs
            this.addSystemLog(`${message}: ${error?.message || error}`, 'error');
            
            // Mantener máximo 500 errores
            if (this.errorLogs.length > 500) {
                this.errorLogs.shift();
                this.cleanupErrorLogs();
            }
            
        } catch (error) {
            console.error('Error agregando error:', error);
        }
    }

    addErrorLog(message, context = {}) {
        try {
            const timestamp = new Date();
            const errorLog = {
                timestamp,
                type: 'ERROR',
                message,
                context
            };
            
            this.errorLogs.push(errorLog);
            this.updateErrorCount();
            this.renderErrorLog(errorLog);
        } catch (error) {
            console.error('Error agregando log de error:', error);
        }
    }

    renderSystemLog(log) {
        try {
            const container = document.getElementById('systemLogs');
            if (!container) return;
            
            // Si es el primer mensaje, limpiar
            if (container.children.length === 1 && 
                container.children[0].querySelector('.log-message')?.textContent === 'Sistema iniciado. Esperando selección de canal...') {
                container.innerHTML = '';
            }
            
            const logElement = document.createElement('div');
            logElement.className = `log-entry ${log.type}`;
            
            const time = log.timestamp.toLocaleTimeString();
            logElement.innerHTML = `
                <span class="log-time">[${time}]</span>
                <span class="log-message">${log.message}</span>
            `;
            
            container.appendChild(logElement);
            
        } catch (error) {
            console.error('Error renderizando log del sistema:', error);
        }
    }

    renderErrorLog(error) {
        try {
            const container = document.getElementById('errorLogs');
            if (!container) return;
            
            // Si es el primer mensaje de "no hay errores", limpiar
            if (container.children.length === 1 && 
                container.children[0].querySelector('.error-message')?.textContent === 'No hay errores registrados') {
                container.innerHTML = '';
            }
            
            const errorElement = document.createElement('div');
            errorElement.className = 'error-entry';
            
            const time = error.timestamp.toLocaleTimeString();
            errorElement.innerHTML = `
                <div class="error-header">
                    <span class="error-time">[${time}]</span>
                    <span class="error-type ${error.type}">${error.type}</span>
                    <span class="error-source">${error.context?.channel || 'Sistema'}</span>
                </div>
                <div class="error-message">${error.message}</div>
                ${error.error ? `<div class="error-context">${error.error}</div>` : ''}
            `;
            
            container.appendChild(errorElement);
            
        } catch (error) {
            console.error('Error renderizando log de error:', error);
        }
    }

    cleanupSystemLogs() {
        const container = document.getElementById('systemLogs');
        if (!container) return;
        
        while (container.children.length > 100) {
            container.removeChild(container.firstChild);
        }
    }

    cleanupErrorLogs() {
        const container = document.getElementById('errorLogs');
        if (!container) return;
        
        while (container.children.length > 50) {
            container.removeChild(container.firstChild);
        }
    }

    // ============================================
    // EVENT LISTENERS
    // ============================================

    setupEventListeners() {
        try {
            // Botones principales
            this.setupMainButtons();
            
            // Controles del reproductor
            this.setupPlayerControls();
            
            // Tabs
            this.setupTabs();
            
            // Búsqueda y filtros
            this.setupSearch();
            
            // Modales
            this.setupModals();
            
            // Configuración
            this.setupSettings();
            
            // Eventos globales
            this.setupGlobalEvents();
            
            this.addSystemLog('Event listeners configurados', 'info');
            
        } catch (error) {
            this.addError('Error configurando event listeners', error);
        }
    }

    setupMainButtons() {
        // Reproducir
        document.getElementById('playChannel').addEventListener('click', () => {
            this.playChannel();
        });
        
        // Detener
        document.getElementById('stopChannel').addEventListener('click', () => {
            this.stopChannel();
        });
        
        // Cambiar credenciales
        document.getElementById('nextCredentials').addEventListener('click', () => {
            if (this.isPlaying && this.currentChannel) {
                this.addSystemLog('Cambio manual de credenciales solicitado', 'info');
                this.retryConnection();
            }
        });
        
        // Forzar reproducción
        document.getElementById('forcePlay').addEventListener('click', async () => {
            if (this.currentStreamUrl && this.videoPlayer) {
                try {
                    await this.videoPlayer.play();
                    this.addSystemLog('Reproducción forzada exitosa', 'success');
                } catch (error) {
                    this.addError('Error forzando reproducción', error);
                }
            }
        });
        
        // Test conexión
        document.getElementById('testConnection').addEventListener('click', () => {
            if (this.currentChannel) {
                this.addSystemLog('Test de conexión manual iniciado', 'info');
                this.testConnection(this.currentStreamUrl || this.currentChannel.url);
            }
        });
        
        // Refrescar listas
        document.getElementById('refreshLists').addEventListener('click', () => {
            this.loadLists();
        });
        
        // Refrescar credenciales
        document.getElementById('refreshCredentials').addEventListener('click', () => {
            this.loadUsers();
        });
        
        // Desbloquear todos
        document.getElementById('unblockAll')?.addEventListener('click', () => {
            this.unblockAllUsers();
        });
    }

    setupPlayerControls() {
        // Pantalla completa
        document.getElementById('fullscreenToggle')?.addEventListener('click', () => {
            if (!document.fullscreenElement) {
                document.documentElement.requestFullscreen();
            } else {
                document.exitFullscreen();
            }
        });
        
        // Copiar URL
        document.getElementById('copyUrl')?.addEventListener('click', () => {
            if (this.currentStreamUrl) {
                navigator.clipboard.writeText(this.currentStreamUrl).then(() => {
                    this.addSystemLog('URL copiada al portapapeles', 'success');
                }).catch(err => {
                    this.addError('Error copiando URL', err);
                });
            }
        });
        
        // Favorito
        document.getElementById('saveChannel')?.addEventListener('click', () => {
            if (this.currentChannel) {
                this.addSystemLog(`Canal "${this.currentChannel.name}" agregado a favoritos`, 'success');
            }
        });
    }

    setupTabs() {
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const tab = e.target.dataset.tab;
                this.switchTab(tab);
            });
        });
        
        // Limpiar logs
        document.getElementById('clearLogs')?.addEventListener('click', () => {
            this.systemLogs = [];
            const container = document.getElementById('systemLogs');
            if (container) {
                container.innerHTML = '<div class="log-entry info">Logs limpiados</div>';
            }
        });
        
        // Limpiar errores
        document.getElementById('clearErrors')?.addEventListener('click', () => {
            this.errorLogs = [];
            const container = document.getElementById('errorLogs');
            if (container) {
                container.innerHTML = '<div class="error-entry"><div class="error-message">No hay errores registrados</div></div>';
            }
            this.updateErrorCount();
        });
        
        // Exportar logs
        document.getElementById('exportLogs')?.addEventListener('click', () => {
            this.exportLogs();
        });
        
        // Exportar errores
        document.getElementById('exportErrors')?.addEventListener('click', () => {
            this.exportErrors();
        });
        
        // Auto-scroll toggle
        document.getElementById('toggleAutoScroll')?.addEventListener('click', (e) => {
            this.config.autoScrollLogs = !this.config.autoScrollLogs;
            e.target.classList.toggle('active', this.config.autoScrollLogs);
            this.addSystemLog(`Auto-scroll logs: ${this.config.autoScrollLogs ? 'Activado' : 'Desactivado'}`, 'info');
        });
    }

    setupSearch() {
        // Buscador de canales
        document.getElementById('searchChannel')?.addEventListener('input', (e) => {
            this.filterChannels(e.target.value);
        });
        
        // Limpiar filtro
        document.getElementById('clearFilter')?.addEventListener('click', () => {
            document.getElementById('searchChannel').value = '';
            this.filterChannels('');
        });
    }

    setupModals() {
        // Ver logs de errores
        document.getElementById('viewLogs')?.addEventListener('click', () => {
            this.showErrorModal();
        });
        
        // Subir M3U
        document.getElementById('uploadM3U')?.addEventListener('click', () => {
            this.showUploadModal();
        });
        
        // Configuración
        document.getElementById('settingsBtn')?.addEventListener('click', () => {
            this.showSettingsModal();
        });
        
        // Cerrar modales
        document.querySelectorAll('.modal-close').forEach(btn => {
            btn.addEventListener('click', () => {
                btn.closest('.modal').classList.remove('active');
            });
        });
        
        // Clic fuera del modal para cerrar
        document.querySelectorAll('.modal').forEach(modal => {
            modal.addEventListener('click', (e) => {
                if (e.target === modal) {
                    modal.classList.remove('active');
                }
            });
        });
    }

    setupSettings() {
        // Guardar configuración
        document.getElementById('saveSettings')?.addEventListener('click', () => {
            this.saveConfigFromUI();
        });
        
        // Restaurar configuración
        document.getElementById('resetSettings')?.addEventListener('click', () => {
            this.resetConfig();
        });
    }

    setupGlobalEvents() {
        // Eventos del teclado
        document.addEventListener('keydown', (e) => {
            // Espacio para play/pause
            if (e.code === 'Space' && this.videoPlayer) {
                e.preventDefault();
                if (this.videoPlayer.paused) {
                    this.videoPlayer.play();
                } else {
                    this.videoPlayer.pause();
                }
            }
            
            // F para pantalla completa
            if (e.code === 'KeyF') {
                if (!document.fullscreenElement) {
                    document.documentElement.requestFullscreen();
                } else {
                    document.exitFullscreen();
                }
            }
            
            // M para mute
            if (e.code === 'KeyM' && this.videoPlayer) {
                this.videoPlayer.muted = !this.videoPlayer.muted;
            }
        });
        
        // Cambio en conexión de red
        window.addEventListener('online', () => {
            this.addSystemLog('Conexión a internet restablecida', 'success');
            this.updateStatus('Online', 'connected');
        });
        
        window.addEventListener('offline', () => {
            this.addSystemLog('Conexión a internet perdida', 'error');
            this.updateStatus('Offline', 'error');
            this.stopChannel();
        });
        
        // Manejo de errores globales
        window.addEventListener('error', (event) => {
            this.addError('Error global no capturado', event.error);
        });
        
        window.addEventListener('unhandledrejection', (event) => {
            this.addError('Promesa no manejada', event.reason);
        });
    }

    // ============================================
    // FUNCIONALIDADES ADICIONALES
    // ============================================

    switchTab(tabName) {
        try {
            // Actualizar botones de tabs
            document.querySelectorAll('.tab-btn').forEach(btn => {
                btn.classList.remove('active');
                if (btn.dataset.tab === tabName) {
                    btn.classList.add('active');
                }
            });
            
            // Actualizar contenido de tabs
            document.querySelectorAll('.tab-pane').forEach(pane => {
                pane.classList.remove('active');
                if (pane.id === `tab-${tabName}`) {
                    pane.classList.add('active');
                }
            });
            
        } catch (error) {
            this.addError('Error cambiando de tab', error);
        }
    }

    filterChannels(searchTerm) {
        try {
            const items = document.querySelectorAll('.channel-item');
            const groups = document.querySelectorAll('.channel-group');
            
            if (!searchTerm) {
                items.forEach(item => item.style.display = 'flex');
                groups.forEach(group => group.style.display = 'block');
                return;
            }
            
            const search = searchTerm.toLowerCase();
            let visibleGroups = new Set();
            
            items.forEach(item => {
                const channelName = item.querySelector('.channel-name').textContent.toLowerCase();
                if (channelName.includes(search)) {
                    item.style.display = 'flex';
                    const group = item.closest('.channel-group');
                    if (group) {
                        visibleGroups.add(group);
                        group.style.display = 'block';
                        group.querySelector('.group-content').style.display = 'block';
                    }
                } else {
                    item.style.display = 'none';
                }
            });
            
            // Ocultar grupos sin resultados
            groups.forEach(group => {
                if (!visibleGroups.has(group)) {
                    group.style.display = 'none';
                }
            });
            
        } catch (error) {
            this.addError('Error filtrando canales', error);
        }
    }

    showErrorModal() {
        try {
            const modal = document.getElementById('errorModal');
            const detailsContainer = document.getElementById('errorDetails');
            
            if (!modal || !detailsContainer) return;
            
            // Limpiar contenido anterior
            detailsContainer.innerHTML = '';
            
            // Agregar últimos 20 errores
            const recentErrors = this.errorLogs.slice(-20).reverse();
            
            if (recentErrors.length === 0) {
                detailsContainer.innerHTML = '<div class="empty-state">No hay errores para mostrar</div>';
            } else {
                recentErrors.forEach(error => {
                    const errorElement = document.createElement('div');
                    errorElement.className = 'error-detail-item';
                    
                    const time = error.timestamp.toLocaleString();
                    errorElement.innerHTML = `
                        <div class="error-detail-header">
                            <span class="error-detail-time">${time}</span>
                            <span class="error-detail-type">${error.type}</span>
                        </div>
                        <div class="error-detail-message">${error.message}</div>
                        ${error.error ? `<div class="error-detail-context">${error.error}</div>` : ''}
                        ${error.context ? `<div class="error-detail-context">${JSON.stringify(error.context, null, 2)}</div>` : ''}
                    `;
                    
                    detailsContainer.appendChild(errorElement);
                });
            }
            
            modal.classList.add('active');
            
        } catch (error) {
            this.addError('Error mostrando modal de errores', error);
        }
    }

    showUploadModal() {
        const modal = document.getElementById('uploadModal');
        if (modal) {
            modal.classList.add('active');
        }
    }

    showSettingsModal() {
        const modal = document.getElementById('settingsModal');
        if (modal) {
            modal.classList.add('active');
        }
    }

    saveConfigFromUI() {
        try {
            // Recoger valores de la UI
            this.config.maxRetries = parseInt(document.getElementById('maxRetries').value) || 5;
            this.config.retryDelay = parseInt(document.getElementById('retryDelay').value) || 2000;
            this.config.connectionTimeout = parseInt(document.getElementById('connectionTimeout').value) || 10000;
            this.config.autoPlay = document.getElementById('autoPlay').checked;
            this.config.preferHls = document.getElementById('preferHls').checked;
            this.config.muteOnStart = document.getElementById('muteOnStart').checked;
            this.config.autoScrollLogs = document.getElementById('autoScrollLogs').checked;
            this.config.showPasswords = document.getElementById('showPasswords').checked;
            this.config.theme = document.getElementById('theme').value;
            
            // Guardar
            this.saveConfig();
            
            // Aplicar cambios
            this.applyConfigToUI();
            this.updateCredentialsDisplay();
            
            // Cerrar modal
            document.getElementById('settingsModal').classList.remove('active');
            
        } catch (error) {
            this.addError('Error guardando configuración desde UI', error);
        }
    }

    resetConfig() {
        try {
            // Configuración por defecto
            this.config = {
                maxRetries: 5,
                retryDelay: 2000,
                connectionTimeout: 10000,
                autoPlay: true,
                preferHls: true,
                muteOnStart: true,
                autoScrollLogs: true,
                showPasswords: false,
                theme: 'dark',
                currentServer: '77.72.17.215'
            };
            
            // Aplicar a UI
            this.applyConfigToUI();
            
            this.addSystemLog('Configuración restaurada a valores por defecto', 'success');
            
        } catch (error) {
            this.addError('Error restaurando configuración', error);
        }
    }

    exportLogs() {
        try {
            const logsText = this.systemLogs.map(log => 
                `[${log.timestamp.toISOString()}] [${log.type}] ${log.message}`
            ).join('\n');
            
            this.downloadFile(logsText, `veneno_logs_${new Date().toISOString().split('T')[0]}.txt`);
            this.addSystemLog('Logs exportados exitosamente', 'success');
            
        } catch (error) {
            this.addError('Error exportando logs', error);
        }
    }

    exportErrors() {
        try {
            const errorsText = this.errorLogs.map(error => 
                `[${error.timestamp.toISOString()}] [${error.type}] ${error.message}\n` +
                `Error: ${error.error || 'N/A'}\n` +
                `Contexto: ${JSON.stringify(error.context || {}, null, 2)}\n` +
                `---`
            ).join('\n\n');
            
            this.downloadFile(errorsText, `veneno_errors_${new Date().toISOString().split('T')[0]}.txt`);
            this.addSystemLog('Errores exportados exitosamente', 'success');
            
        } catch (error) {
            this.addError('Error exportando errores', error);
        }
    }

    downloadFile(content, filename) {
        const blob = new Blob([content], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
    }

    checkSystemHealth() {
        // Verificar memoria (uso aproximado)
        const usedMB = Math.round(performance.memory?.usedJSHeapSize / 1048576) || 0;
        const totalMB = Math.round(performance.memory?.totalJSHeapSize / 1048576) || 0;
        
        if (usedMB > 500) {
            this.addSystemLog(`Alto uso de memoria: ${usedMB}MB/${totalMB}MB`, 'warning');
        }
        
        // Verificar número de logs
        if (this.systemLogs.length > 800) {
            this.addSystemLog('Muchos logs acumulados, considerá limpiar', 'info');
        }
    }

    handleCriticalError(message, error) {
        this.addError(`ERROR CRÍTICO: ${message}`, error);
        this.updateStatus('Error crítico', 'error');
        
        // Mostrar mensaje al usuario
        setTimeout(() => {
            alert(`Error crítico: ${message}\n\n${error?.message || 'Error desconocido'}\n\nPor favor, recarga la página.`);
        }, 1000);
    }

    // ============================================
    // HERRAMIENTAS DE DEPURACIÓN
    // ============================================

    debugURLParsing() {
        const testUrls = [
            'http://77.72.17.215:80/*/**/8284',
            'http://77.72.17.215:80/movie/*/**/43480.mkv',
            'https://example.com/*/**/1234',
            'http://invalid.url'
        ];
        
        console.group('DEBUG: Parseo de URLs');
        testUrls.forEach(url => {
            console.log('URL:', url);
            const parsed = this.parseChannelUrl(url);
            console.log('Resultado:', parsed);
        });
        console.groupEnd();
    }

    debugCredentials() {
        console.group('DEBUG: Estado de Credenciales');
        console.log('Total usuarios:', this.users.length);
        console.log('Disponibles:', this.availableUsers.length);
        console.log('En uso:', this.usedUsers.length);
        console.log('Bloqueados:', this.blockedUsers.length);
        console.log('Usuarios:', this.users);
        console.groupEnd();
    }

    debugPlayerState() {
        console.group('DEBUG: Estado del Reproductor');
        console.log('Reproduciendo:', this.isPlaying);
        console.log('Buffering:', this.isBuffering);
        console.log('Canal actual:', this.currentChannel);
        console.log('Credenciales actuales:', this.currentCredentials);
        console.log('URL stream:', this.currentStreamUrl);
        console.log('Video element:', this.videoPlayer);
        console.log('HLS instance:', this.hls);
        console.groupEnd();
    }

    runCompatibilityTest() {
        console.group('DEBUG: Test de Compatibilidad');
        console.log('Browser Info:', this.browserInfo);
        console.log('HLS Support:', this.supportsHls);
        console.log('HLS.js Loaded:', typeof Hls !== 'undefined');
        console.log('MPEG-TS Support:', this.supportsMpegUrl);
        
        // Test de creación de video element
        const testVideo = document.createElement('video');
        console.log('Video element created:', !!testVideo);
        console.log('Can play MP4:', testVideo.canPlayType('video/mp4'));
        console.log('Can play HLS:', testVideo.canPlayType('application/vnd.apple.mpegurl'));
        
        testVideo.remove();
        console.groupEnd();
        
        this.addSystemLog('Test de compatibilidad ejecutado, ver consola', 'info');
    }
}

// ============================================
// INICIALIZACIÓN DE LA APLICACIÓN
// ============================================

document.addEventListener('DOMContentLoaded', async () => {
    try {
        // Esperar a que HLS.js se cargue si es necesario
        if (typeof Hls === 'undefined') {
            console.warn('HLS.js no cargado, intentando cargar...');
            // En un entorno real, podrías cargar HLS.js dinámicamente aquí
        }
        
        // Inicializar la aplicación
        window.player = new IPTVPlayer();
        
        // Hacer disponible para depuración en consola
        window.debugPlayer = () => window.player;
        
        console.log('VENENO REPRO inicializado correctamente');
        console.log('Usa window.player para acceder a la instancia');
        console.log('Usa window.debugPlayer() para herramientas de depuración');
        
    } catch (error) {
        console.error('ERROR CRÍTICO inicializando aplicación:', error);
        
        // Mostrar mensaje de error al usuario
        document.body.innerHTML = `
            <div class="critical-error" style="
                color: white;
                padding: 40px;
                text-align: center;
                background: linear-gradient(135deg, #1a1a2e, #16213e);
                min-height: 100vh;
                display: flex;
                flex-direction: column;
                justify-content: center;
                align-items: center;
                gap: 20px;
            ">
                <h1 style="color: #ff4757; font-size: 2.5rem;">
                    <i class="fas fa-exclamation-triangle"></i> Error Crítico
                </h1>
                <p style="font-size: 1.2rem;">No se pudo inicializar el reproductor VENENO</p>
                <div style="background: rgba(255, 71, 87, 0.1); padding: 20px; border-radius: 10px; max-width: 600px;">
                    <p><strong>Error:</strong> ${error.message}</p>
                    <p><strong>Stack:</strong> ${error.stack}</p>
                </div>
                <div style="display: flex; gap: 15px; margin-top: 30px;">
                    <button onclick="location.reload()" style="
                        padding: 12px 24px;
                        background: linear-gradient(45deg, #3498db, #2980b9);
                        color: white;
                        border: none;
                        border-radius: 5px;
                        cursor: pointer;
                        font-weight: bold;
                    ">
                        <i class="fas fa-redo"></i> Recargar Página
                    </button>
                    <button onclick="showDebugInfo()" style="
                        padding: 12px 24px;
                        background: rgba(255, 255, 255, 0.1);
                        color: white;
                        border: 1px solid rgba(255, 255, 255, 0.3);
                        border-radius: 5px;
                        cursor: pointer;
                    ">
                        <i class="fas fa-bug"></i> Información de Depuración
                    </button>
                </div>
                <div id="debugInfo" style="
                    display: none;
                    margin-top: 20px;
                    background: rgba(0, 0, 0, 0.3);
                    padding: 20px;
                    border-radius: 10px;
                    max-width: 600px;
                    text-align: left;
                    font-family: 'Courier New', monospace;
                    font-size: 0.9rem;
                ">
                    <h3>Información del Navegador:</h3>
                    <pre>${JSON.stringify({
                        userAgent: navigator.userAgent,
                        platform: navigator.platform,
                        online: navigator.onLine,
                        cookies: navigator.cookieEnabled,
                        languages: navigator.languages,
                        videoSupport: (() => {
                            const video = document.createElement('video');
                            return {
                                mp4: video.canPlayType('video/mp4'),
                                webm: video.canPlayType('video/webm'),
                                m3u8: video.canPlayType('application/vnd.apple.mpegurl'),
                                mpegurl: video.canPlayType('application/x-mpegURL')
                            };
                        })()
                    }, null, 2)}</pre>
                </div>
            </div>
        `;
        
        window.showDebugInfo = function() {
            document.getElementById('debugInfo').style.display = 'block';
        };
    }
});
[file content end]