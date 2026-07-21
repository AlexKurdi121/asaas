// server.js - Complete working API with GET endpoints
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const axios = require('axios');
const crypto = require('crypto');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// ============================================================
// Middleware
// ============================================================
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(morgan('combined'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ============================================================
// Stalker Portal Service
// ============================================================
class StalkerService {
  constructor(config) {
    this.serverUrl = config.serverUrl;
    this.macId = config.macId;
    this.serial = config.serial || this.generateSerial();
    this.deviceId1 = config.deviceId1 || this.generateDeviceId();
    this.deviceId2 = config.deviceId2 || this.generateDeviceId();
    this.signature = config.signature || this.generateSignature();
    this.token = null;
    this.random = null;
    this.session = axios.create({
      timeout: 30000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (QtEmbedded; U; Linux; C) AppleWebKit/533.3 (KHTML, like Gecko) MAG200 stbapp ver: 2 rev: 250 Safari/533.3',
        'X-User-Agent': 'Model: MAG250; Link: WiFi',
        'Accept': '*/*',
        'Accept-Language': 'en-US,en;q=0.9',
        'Accept-Encoding': 'gzip, deflate',
        'Connection': 'keep-alive'
      }
    });
    
    this.session.defaults.headers['Cookie'] = `mac=${this.macId}; stb_lang=en; timezone=GMT`;
  }

  generateSerial() {
    return crypto.randomBytes(8).toString('hex').toUpperCase();
  }

  generateDeviceId() {
    return crypto.randomBytes(8).toString('hex').toLowerCase();
  }

  generateSignature() {
    return crypto.randomBytes(8).toString('hex').toLowerCase();
  }

  getServerUrl() {
    const base = this.serverUrl;
    if (base.endsWith('/c/')) {
      return base.replace('/c/', '/server/load.php');
    } else if (base.endsWith('/')) {
      return base + 'server/load.php';
    } else {
      return base + '/server/load.php';
    }
  }

  async handshake() {
    const url = `${this.getServerUrl()}?type=stb&action=handshake&token=&JsHttpRequest=1-xml`;
    
    try {
      console.log(`Handshake URL: ${url}`);
      const response = await this.session.get(url);
      
      let data;
      try {
        data = response.data;
      } catch {
        const jsonMatch = response.data.match(/\{.*\}/);
        if (jsonMatch) {
          data = JSON.parse(jsonMatch[0]);
        } else {
          return false;
        }
      }
      
      if (data.js && data.js.token) {
        this.token = data.js.token;
        this.random = data.js.random || '';
        return true;
      }
      
      if (data.token) {
        this.token = data.token;
        this.random = data.random || '';
        return true;
      }
      
      return false;
    } catch (error) {
      console.error('Handshake error:', error.message);
      return false;
    }
  }

  async getProfile() {
    if (!this.token) {
      if (!await this.handshake()) {
        return null;
      }
    }
    
    const headers = {
      'Authorization': `Bearer ${this.token}`,
      'User-Agent': 'Mozilla/5.0 (QtEmbedded; U; Linux; C) AppleWebKit/533.3 (KHTML, like Gecko) MAG200 stbapp ver: 2 rev: 250 Safari/533.3',
      'X-User-Agent': 'Model: MAG250; Link: WiFi',
      'Referer': this.serverUrl,
      'Cookie': `mac=${this.macId}; stb_lang=en; timezone=GMT`
    };
    
    const params = {
      type: 'stb',
      action: 'get_profile',
      hd: '1',
      ver: 'ImageDescription: 0.2.18-r14-pub-250; ImageDate: Fri Jan 15 15:20:44 EET 2016; PORTAL version: 5.1.0; API Version: JS API version: 328; STB API version: 134; Player Engine version: 0x566',
      num_banks: '2',
      sn: this.serial,
      stb_type: 'MAG250',
      image_version: '218',
      video_out: 'hdmi',
      device_id: this.deviceId1,
      device_id2: this.deviceId2,
      signature: this.signature,
      auth_second_step: '1',
      hw_version: '1.7-BD-00',
      not_valid_token: '0',
      client_type: 'STB',
      hw_version_2: '36da041e6358ee8f8801105e36a63474',
      timestamp: Math.floor(Date.now() / 1000),
      api_signature: '263',
      metrics: JSON.stringify({
        mac: this.macId,
        sn: this.serial,
        model: 'MAG250',
        type: 'STB',
        uid: '',
        random: this.random
      }),
      JsHttpRequest: '1-xml'
    };
    
    const url = `${this.getServerUrl()}?${new URLSearchParams(params).toString()}`;
    
    try {
      console.log(`Profile URL: ${url}`);
      const response = await this.session.get(url, { headers });
      
      let data;
      try {
        data = response.data;
      } catch {
        const jsonMatch = response.data.match(/\{.*\}/);
        if (jsonMatch) {
          data = JSON.parse(jsonMatch[0]);
        } else {
          return null;
        }
      }
      
      if (data.js) {
        return {
          name: data.js.fname || data.js.name || 'Unknown',
          expiry: data.js.expirydate || data.js.expire_billing_date || 'N/A',
          username: data.js.login || '',
          password: data.js.password || ''
        };
      }
      return null;
    } catch (error) {
      console.error('Profile error:', error.message);
      return null;
    }
  }

  async getChannels() {
    if (!this.token) {
      if (!await this.handshake()) {
        return null;
      }
    }
    
    const headers = {
      'Authorization': `Bearer ${this.token}`,
      'User-Agent': 'Mozilla/5.0 (QtEmbedded; U; Linux; C) AppleWebKit/533.3 (KHTML, like Gecko) MAG200 stbapp ver: 2 rev: 250 Safari/533.3',
      'X-User-Agent': 'Model: MAG250; Link: WiFi',
      'Referer': this.serverUrl,
      'Cookie': `mac=${this.macId}; stb_lang=en; timezone=GMT`
    };
    
    const url = `${this.getServerUrl()}?type=itv&action=get_all_channels&JsHttpRequest=1-xml`;
    
    try {
      console.log(`Channels URL: ${url}`);
      const response = await this.session.get(url, { headers });
      
      let data;
      try {
        data = response.data;
      } catch {
        const jsonMatch = response.data.match(/\{.*\}/);
        if (jsonMatch) {
          data = JSON.parse(jsonMatch[0]);
        } else {
          return null;
        }
      }
      
      if (data.js && data.js.data) {
        return data.js.data.map(ch => ({
          id: ch.id || '',
          title: ch.name || '',
          logo: ch.logo || '',
          cmd: ch.cmd || '',
          tv_genre_id: ch.tv_genre_id || '0'
        }));
      }
      return null;
    } catch (error) {
      console.error('Channels error:', error.message);
      return null;
    }
  }

  async getGenres() {
    if (!this.token) {
      if (!await this.handshake()) {
        return null;
      }
    }
    
    const headers = {
      'Authorization': `Bearer ${this.token}`,
      'User-Agent': 'Mozilla/5.0 (QtEmbedded; U; Linux; C) AppleWebKit/533.3 (KHTML, like Gecko) MAG200 stbapp ver: 2 rev: 250 Safari/533.3',
      'X-User-Agent': 'Model: MAG250; Link: WiFi',
      'Referer': this.serverUrl,
      'Cookie': `mac=${this.macId}; stb_lang=en; timezone=GMT`
    };
    
    const url = `${this.getServerUrl()}?type=itv&action=get_genres&JsHttpRequest=1-xml`;
    
    try {
      const response = await this.session.get(url, { headers });
      
      let data;
      try {
        data = response.data;
      } catch {
        const jsonMatch = response.data.match(/\{.*\}/);
        if (jsonMatch) {
          data = JSON.parse(jsonMatch[0]);
        } else {
          return null;
        }
      }
      
      if (data.js) {
        const genres = {};
        for (const g of data.js) {
          if (g && g.id && g.title) {
            genres[String(g.id)] = g.title;
          }
        }
        return genres;
      }
      return null;
    } catch (error) {
      console.error('Genres error:', error.message);
      return null;
    }
  }
}

// ============================================================
// M3U Generator
// ============================================================
class M3UGenerator {
  static generate(channels, genres, streamUrlTemplate, appName = 'IPTV Portal', genreFilter = null) {
    if (!channels || channels.length === 0) {
      return null;
    }
    
    const m3u = ['#EXTM3U', `#PLAYLIST: ${appName}`];
    
    // Group by category
    const categories = {};
    for (const ch of channels) {
      const genreId = ch.tv_genre_id || '0';
      
      if (genreFilter && !genreFilter.includes(genreId)) {
        continue;
      }
      
      let category = 'Uncategorized';
      if (genres && genres[genreId]) {
        category = genres[genreId];
      }
      
      if (!categories[category]) {
        categories[category] = [];
      }
      categories[category].push(ch);
    }
    
    // Sort categories
    for (const category of Object.keys(categories).sort()) {
      m3u.push(`\n#EXTGRP:${category}`);
      
      // Sort channels by title
      for (const ch of categories[category].sort((a, b) => (a.title || '').localeCompare(b.title || ''))) {
        const title = ch.title || 'Unknown';
        const channelId = ch.id || '';
        let logo = ch.logo || '';
        
        if (logo && !logo.startsWith('http')) {
          logo = logo.startsWith('/') ? '' : `https://${logo}`;
        }
        
        const streamUrl = streamUrlTemplate.replace('{id}', String(channelId));
        
        m3u.push(
          `#EXTINF:-1 tvg-id="${channelId}" ` +
          `tvg-name="${title}" ` +
          `tvg-logo="${logo}" ` +
          `group-title="${category}",${title}`
        );
        m3u.push(streamUrl);
      }
    }
    
    return m3u.join('\n');
  }
}

// ============================================================
// Validation Middleware for GET
// ============================================================
const validateGetConnection = (req, res, next) => {
  const { serverUrl, macId } = req.query;

  if (!serverUrl) {
    return res.status(400).json({
      success: false,
      message: 'Server URL is required (query parameter: serverUrl)'
    });
  }

  if (!macId) {
    return res.status(400).json({
      success: false,
      message: 'MAC ID is required (query parameter: macId)'
    });
  }

  const macRegex = /^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$/;
  if (!macRegex.test(macId)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid MAC ID format. Use format: 00:1A:79:XX:XX:XX'
    });
  }

  let fixedServerUrl = serverUrl.trim();
  if (!fixedServerUrl.endsWith('/')) {
    fixedServerUrl += '/';
  }
  if (!fixedServerUrl.endsWith('/c/')) {
    fixedServerUrl += 'c/';
  }

  req.query.serverUrl = fixedServerUrl;
  next();
};

// ============================================================
// Controllers (GET versions)
// ============================================================
const IPTVController = {
  async connect(req, res) {
    try {
      const { serverUrl, macId, serial, deviceId1, deviceId2, signature } = req.query;
      
      const portal = new StalkerService({
        serverUrl,
        macId,
        serial,
        deviceId1,
        deviceId2,
        signature
      });
      
      const handshakeResult = await portal.handshake();
      if (!handshakeResult) {
        return res.status(400).json({
          success: false,
          message: 'Handshake failed! The portal might be down or URL is incorrect.'
        });
      }
      
      const profile = await portal.getProfile();
      const genres = await portal.getGenres();
      const channels = await portal.getChannels();
      
      if (!channels) {
        return res.status(400).json({
          success: false,
          message: 'Failed to fetch channels!'
        });
      }
      
      res.json({
        success: true,
        data: {
          profile,
          genres,
          channels,
          channelCount: channels.length,
          handshake: {
            token: portal.token,
            random: portal.random
          }
        }
      });
    } catch (error) {
      console.error('Connect error:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Internal server error'
      });
    }
  },

  async downloadM3U(req, res) {
    try {
      const { serverUrl, macId, serial, deviceId1, deviceId2, signature, streamUrl } = req.query;
      
      const portal = new StalkerService({
        serverUrl,
        macId,
        serial,
        deviceId1,
        deviceId2,
        signature
      });
      
      const handshakeResult = await portal.handshake();
      if (!handshakeResult) {
        return res.status(400).json({
          success: false,
          message: 'Handshake failed!'
        });
      }
      
      const genres = await portal.getGenres();
      const channels = await portal.getChannels();
      
      if (!channels) {
        return res.status(400).json({
          success: false,
          message: 'Failed to fetch channels!'
        });
      }
      
      const streamUrlTemplate = streamUrl || 'live.php?id={id}';
      const m3u = M3UGenerator.generate(
        channels,
        genres || {},
        streamUrlTemplate,
        'IPTV Portal'
      );
      
      if (!m3u) {
        return res.status(400).json({
          success: false,
          message: 'Failed to generate M3U playlist'
        });
      }
      
      res.setHeader('Content-Type', 'audio/x-mpegurl');
      res.setHeader('Content-Disposition', `attachment; filename=iptv_playlist_${Date.now()}.m3u`);
      res.send(m3u);
    } catch (error) {
      console.error('Download error:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Internal server error'
      });
    }
  },

  async downloadCategorizedM3U(req, res) {
    try {
      const { serverUrl, macId, serial, deviceId1, deviceId2, signature, streamUrl } = req.query;
      
      const portal = new StalkerService({
        serverUrl,
        macId,
        serial,
        deviceId1,
        deviceId2,
        signature
      });
      
      const handshakeResult = await portal.handshake();
      if (!handshakeResult) {
        return res.status(400).json({
          success: false,
          message: 'Handshake failed!'
        });
      }
      
      const genres = await portal.getGenres();
      const channels = await portal.getChannels();
      
      if (!channels) {
        return res.status(400).json({
          success: false,
          message: 'Failed to fetch channels!'
        });
      }
      
      const streamUrlTemplate = streamUrl || 'live.php?id={id}';
      const m3u = M3UGenerator.generate(
        channels,
        genres || {},
        streamUrlTemplate,
        'IPTV Portal (Categorized)'
      );
      
      if (!m3u) {
        return res.status(400).json({
          success: false,
          message: 'Failed to generate categorized M3U playlist'
        });
      }
      
      res.setHeader('Content-Type', 'audio/x-mpegurl');
      res.setHeader('Content-Disposition', `attachment; filename=iptv_categorized_${Date.now()}.m3u`);
      res.send(m3u);
    } catch (error) {
      console.error('Download categorized error:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Internal server error'
      });
    }
  },

  async getChannels(req, res) {
    try {
      const { serverUrl, macId, serial, deviceId1, deviceId2, signature } = req.query;
      
      const portal = new StalkerService({
        serverUrl,
        macId,
        serial,
        deviceId1,
        deviceId2,
        signature
      });
      
      const channels = await portal.getChannels();
      
      if (!channels) {
        return res.status(400).json({
          success: false,
          message: 'Failed to fetch channels!'
        });
      }
      
      res.json({
        success: true,
        data: {
          channels,
          count: channels.length
        }
      });
    } catch (error) {
      console.error('Get channels error:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Internal server error'
      });
    }
  },

  async getGenres(req, res) {
    try {
      const { serverUrl, macId, serial, deviceId1, deviceId2, signature } = req.query;
      
      const portal = new StalkerService({
        serverUrl,
        macId,
        serial,
        deviceId1,
        deviceId2,
        signature
      });
      
      const genres = await portal.getGenres();
      
      if (!genres) {
        return res.status(400).json({
          success: false,
          message: 'Failed to fetch genres!'
        });
      }
      
      res.json({
        success: true,
        data: {
          genres,
          count: Object.keys(genres).length
        }
      });
    } catch (error) {
      console.error('Get genres error:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Internal server error'
      });
    }
  },

  async getProfile(req, res) {
    try {
      const { serverUrl, macId, serial, deviceId1, deviceId2, signature } = req.query;
      
      const portal = new StalkerService({
        serverUrl,
        macId,
        serial,
        deviceId1,
        deviceId2,
        signature
      });
      
      const profile = await portal.getProfile();
      
      if (!profile) {
        return res.status(400).json({
          success: false,
          message: 'Failed to fetch profile!'
        });
      }
      
      res.json({
        success: true,
        data: profile
      });
    } catch (error) {
      console.error('Get profile error:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Internal server error'
      });
    }
  },

  async testConnection(req, res) {
    try {
      const { serverUrl, macId, serial, deviceId1, deviceId2, signature } = req.query;
      
      const portal = new StalkerService({
        serverUrl,
        macId,
        serial,
        deviceId1,
        deviceId2,
        signature
      });
      
      const handshakeResult = await portal.handshake();
      
      res.json({
        success: handshakeResult,
        message: handshakeResult ? 'Connection successful!' : 'Connection failed!',
        data: handshakeResult ? {
          token: portal.token,
          random: portal.random
        } : null
      });
    } catch (error) {
      console.error('Test connection error:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Internal server error'
      });
    }
  }
};

// ============================================================
// Routes (GET only)
// ============================================================
app.get('/api/iptv/connect', validateGetConnection, IPTVController.connect);
app.get('/api/iptv/download', validateGetConnection, IPTVController.downloadM3U);
app.get('/api/iptv/download-categorized', validateGetConnection, IPTVController.downloadCategorizedM3U);
app.get('/api/iptv/channels', validateGetConnection, IPTVController.getChannels);
app.get('/api/iptv/genres', validateGetConnection, IPTVController.getGenres);
app.get('/api/iptv/profile', validateGetConnection, IPTVController.getProfile);
app.get('/api/iptv/test', validateGetConnection, IPTVController.testConnection);

// ============================================================
// Root & Health Routes
// ============================================================
app.get('/', (req, res) => {
  res.json({
    name: 'IPTV M3U Downloader API',
    version: '1.0.0',
    endpoints: {
      'GET /api/iptv/connect': 'Connect to portal and fetch channels',
      'GET /api/iptv/download': 'Download full M3U playlist',
      'GET /api/iptv/download-categorized': 'Download categorized M3U playlist',
      'GET /api/iptv/channels': 'Get channel list',
      'GET /api/iptv/genres': 'Get genres',
      'GET /api/iptv/profile': 'Get user profile',
      'GET /api/iptv/test': 'Test connection'
    },
    usage: 'All parameters must be passed as query strings'
  });
});

app.get('/health', (req, res) => {
  res.json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    version: '1.0.0'
  });
});

// ============================================================
// Error Handling
// ============================================================
app.use((err, req, res, next) => {
  console.error('Error:', err.stack);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal Server Error',
    error: process.env.NODE_ENV === 'development' ? err.stack : undefined
  });
});

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Endpoint not found'
  });
});

// ============================================================
// Start Server
// ============================================================
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📡 API available at http://localhost:${PORT}/api/iptv`);
  console.log(`🏥 Health check at http://localhost:${PORT}/health`);
  console.log(`\n📋 Example URLs:`);
  console.log(`  GET http://localhost:${PORT}/api/iptv/test?serverUrl=http://4kpro2.com/c/&macId=00:1A:79:70:9D:14`);
  console.log(`  GET http://localhost:${PORT}/api/iptv/connect?serverUrl=http://4kpro2.com/c/&macId=00:1A:79:70:9D:14`);
  console.log(`  GET http://localhost:${PORT}/api/iptv/download?serverUrl=http://4kpro2.com/c/&macId=00:1A:79:70:9D:14`);
});

module.exports = app;