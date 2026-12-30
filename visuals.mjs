import {readFileSync as read,writeFileSync as write,mkdirSync} from 'fs'
import {geoEquirectangular,geoPath} from 'd3-geo'
import {feature} from 'topojson-client'
import {Resvg} from '@resvg/resvg-js'
const data=JSON.parse(read('node_modules/world-atlas/land-110m.json'))
const world=geoPath(geoEquirectangular().translate([400,181]).scale(123)).digits(1)(feature(data,data.objects.land))
const plane=`<defs>
<linearGradient id="wing" x1="0" x2="1" y1="0" y2="1"><stop stop-color="white"/><stop offset="1" stop-color="#cde8ff"/></linearGradient>
<linearGradient id="w" x1="1" y1="0" x2=".5" y2="1"><stop stop-color="white"/><stop offset="1" stop-color="#91d1ff"/></linearGradient>
<linearGradient id="fold" x1="1" y1="0" x2=".2" y2=".9"><stop stop-color="#63cffb"/><stop offset="1" stop-color="#3781fc"/></linearGradient>
</defs>
<path fill="#0e4fc4" d="m55 59 13 50 26-26L147 9z"/>
<path fill="url(#wing)" d="M6 39 148 6Q152 5 150 10L55 63 6 45Q0 42 6 39"/>
<path fill="url(#fold)" d="m55 63 13 46 7-40 74-61z"/>
<path fill="url(#w)" d="m74 70 75-63q2 0 1 4l-22 82q-1 5-6 2z"/>
<path fill="white" opacity=".5" d="m74 70 75-63-72 62 47 26z"/>`
write('art/banner.svg',`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 280">
<defs><pattern id="dots" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.22" fill="#a9e1ff"/></pattern>
<linearGradient id="fade"><stop stop-color="#fff" stop-opacity="0"/><stop offset=".3" stop-color="#fff" stop-opacity=".64"/><stop offset="1" stop-color="#fff" stop-opacity=".93"/></linearGradient>
<mask id="m"><rect width="800" height="280" fill="url(#fade)"/></mask></defs>
<g mask="url(#m)"><path d="${world}" fill="url(#dots)" opacity=".52" transform="translate(10,-20)"/>
<g fill="none" stroke="#8af2ff" stroke-width=".85" opacity=".65">
<path d="M185 108Q306-24 423 82T643 65M423 82Q497 54 560 130M107 132Q280 65 259 236M423 82Q507 117 486 220M643 65Q699 102 743 212"/>
</g>
${[[185,108],[423,82],[643,65],[560,130],[486,220],[259,236]].map(([x,y])=>`<g fill="#b6f9ff"><circle cx="${x}" cy="${y}" r="9" opacity=".25"/><circle cx="${x}" cy="${y}" r="3"/></g>`).join('')}</g>
<path d="M300 145C348 70 499 155 514 78C522 37 454 69 486 97Q534 135 618 71" fill="none" stroke="white" stroke-width="2" stroke-dasharray="5.5 7" stroke-linecap="round" opacity=".86"/>
<g transform="translate(580,16) scale(.86) rotate(-7 78 54)">${plane}</g></svg>`)
const icon=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
<defs><linearGradient id="base" x1=".15" y1="1" x2=".8" y2="0"><stop stop-color="#183cce"/><stop offset=".58" stop-color="#1770ff"/><stop offset="1" stop-color="#19cbf5"/></linearGradient></defs><rect x="64" y="64" width="896" height="896" rx="205" fill="url(#base)"/>
<g transform="translate(183,274) rotate(-8 330 240) scale(4.35)">${plane}</g></svg>`
write('art/brand.svg',icon)
mkdirSync('AppIcon.iconset',{recursive:true})
for(const n of [16,32,128,256,512])for(const scale of [1,2])write(`AppIcon.iconset/icon_${n}x${n}${scale===2?'@2x':''}.png`,new Resvg(icon,{fitTo:{mode:'width',value:n*scale}}).render().asPng())
