import http from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname} from 'node:path'

const mime = {'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.zip':'application/zip',
  '.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon'}
http.createServer(async(req,res)=>{
  let path = req.url.split('?')[0].slice(1) || 'index.html'
  try {
    if (!/^(?:(?:src|fonts|vendor|assets)\/)?[\w.-]+$/.test(path) || !mime[extname(path)]) throw Error()
    const bytes=await readFile(path)
    res.writeHead(200,{'Content-Type':mime[extname(path)],'Cache-Control':'no-store'})
    res.end(bytes)
  } catch {res.writeHead(404).end()}
}).listen(Number(process.env.PORT || 4173),'127.0.0.1',()=>console.log('Serwer gotowy'))

