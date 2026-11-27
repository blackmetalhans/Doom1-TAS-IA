import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { extractWaypoints } from './wad_navigator.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = process.env.PORT || 8080;

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.wasm': 'application/wasm',
    '.wad': 'application/octet-stream',
    '.lmp': 'application/octet-stream',
    '.gif': 'image/gif',
    '.bmp': 'image/bmp',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon'
};

const server = http.createServer((req, res) => {
    // Configuración de encabezados Cross-Origin y CORS para WASM de alto rendimiento
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
    }

    const parsedUrl = new URL(req.url, `http://localhost:${PORT}`);
    const pathname = parsedUrl.pathname;

    // =========================================================================
    // ENDPOINTS DE API REST (SERVICIOS TÁCTICOS TAS)
    // =========================================================================

    if (pathname === '/api/status') {
        const status = {
            status: "online",
            agent: "ANI (Anita Natalia Ibarra)",
            location: "Colín, Región del Maule, Chile",
            engine: "Chocolate Doom v1.9 WASM",
            ticcmdButtonsOffset: "+5",
            record: "MAP01 in 0:05.29 (185 tics)",
            wads: [
                { id: "doom2", name: "Doom 2: Hell on Earth", path: "assets/doom2.wad", exists: fs.existsSync(path.join(__dirname, 'assets/doom2.wad')) },
                { id: "doom1", name: "The Ultimate Doom / Shareware", path: "assets/doom1.wad", exists: fs.existsSync(path.join(__dirname, 'assets/doom1.wad')) }
            ]
        };
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(status, null, 2));
        return;
    }

    if (pathname === '/api/waypoints') {
        const wadParam = parsedUrl.searchParams.get('wad') || 'doom2.wad';
        const mapParam = parsedUrl.searchParams.get('map') || 'MAP01';
        const wadPath = path.join(__dirname, 'assets', wadParam);

        try {
            if (!fs.existsSync(wadPath)) {
                res.writeHead(404, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: `WAD no encontrado: ${wadParam}` }));
                return;
            }

            const waypoints = extractWaypoints(wadPath, mapParam);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
                wad: wadParam,
                map: mapParam,
                count: waypoints.length,
                waypoints
            }, null, 2));
        } catch (err) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: err.message }));
        }
        return;
    }

    if (pathname === '/api/colab-info') {
        const colabInfo = {
            notebookPath: "colab/Doom_TAS_IA_Cloud_Trainer.ipynb",
            colabUrl: "https://colab.research.google.com/notebook#create=true",
            features: [
                "Entrenamiento masivo NEAT distribuido en GPU/TPU",
                "Beam Search multi-episodio (Episodio 1 completo E1M1->E1M8 y MAP01->MAP11)",
                "Exportación instantánea a .lmp Vanilla Doom v1.9",
                "Integración con Agentes de Antigravity MCP"
            ]
        };
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(colabInfo, null, 2));
        return;
    }

    if (pathname === '/api/download-lmp') {
        const fileParam = parsedUrl.searchParams.get('file') || 'map01_tas_ani.lmp';
        const filePath = path.join(__dirname, 'assets', path.basename(fileParam));

        if (!fs.existsSync(filePath)) {
            res.writeHead(404, { 'Content-Type': 'text/plain' });
            res.end(`Archivo .lmp no encontrado: ${fileParam}`);
            return;
        }

        const lmpBuffer = fs.readFileSync(filePath);
        res.writeHead(200, {
            'Content-Type': 'application/octet-stream',
            'Content-Disposition': `attachment; filename="${path.basename(filePath)}"`
        });
        res.end(lmpBuffer);
        return;
    }

    // =========================================================================
    // SERVIDOR ESTÁTICO DE ARCHIVOS (ESTUDIO WEB)
    // =========================================================================

    let relativePath = pathname;
    if (relativePath === '/' || relativePath === '/index.html') {
        relativePath = '/js-client/index.html';
    }

    // Mapeo seguro de rutas
    let safePath = path.normalize(path.join(__dirname, relativePath));
    if (!safePath.startsWith(__dirname)) {
        res.writeHead(403, { 'Content-Type': 'text/plain' });
        res.end("403 Forbidden");
        return;
    }

    // Si no existe directo, verificar si es relativo a js-client
    if (!fs.existsSync(safePath) && !relativePath.startsWith('/js-client')) {
        const clientPath = path.join(__dirname, 'js-client', relativePath);
        if (fs.existsSync(clientPath)) {
            safePath = clientPath;
        }
    }

    if (!fs.existsSync(safePath)) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end(`404 Not Found: ${pathname}`);
        return;
    }

    const stat = fs.statSync(safePath);
    if (stat.isDirectory()) {
        safePath = path.join(safePath, 'index.html');
        if (!fs.existsSync(safePath)) {
            res.writeHead(404, { 'Content-Type': 'text/plain' });
            res.end("404 Directory Index Not Found");
            return;
        }
    }

    const ext = path.extname(safePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': stat.size
    });

    const readStream = fs.createReadStream(safePath);
    readStream.pipe(res);
});

server.listen(PORT, '127.0.0.1', () => {
    console.log("==============================================================================");
    console.log("💜 [ANI-TAS] ESTUDIO WEB LOCAL 'EL MATA-DSDA' ACTIVO");
    console.log(`🌐 Acceso local: http://127.0.0.1:${PORT}`);
    console.log("   - Dashboard interactivo: http://127.0.0.1:8080");
    console.log("   - Extractor BFS API:     http://127.0.0.1:8080/api/waypoints?wad=doom2.wad&map=MAP01");
    console.log("   - Descarga .LMP:         http://127.0.0.1:8080/api/download-lmp?file=map01_tas_ani.lmp");
    console.log("   - Puente Google Colab:   http://127.0.0.1:8080/api/colab-info");
    console.log("==============================================================================");
});

export default server;
