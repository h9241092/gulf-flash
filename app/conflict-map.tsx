"use client";
import { useEffect, useRef, useState } from "react";
import { Plus, Minus, Maximize, Move } from "lucide-react";
import { Button } from "@/components/ui/button";
import { events, type MapEvent } from "./map-data";
type Country={name:string;code:string;geometry:{type:string;coordinates:number[][][]|number[][][][]}};
const project=(lon:number,lat:number)=>[(lon-31)*36,(29-lat)*39];
export default function ConflictMap({selected,onSelect,newsPins=[]}:{selected:string;onSelect:(e:MapEvent)=>void;newsPins:MapEvent[]}){
 const [countries,setCountries]=useState<Country[]>([]),[error,setError]=useState(false),[zoom,setZoom]=useState(1),[pan,setPan]=useState({x:0,y:0}),[unitScale,setUnitScale]=useState(1);
 const svg=useRef<SVGSVGElement>(null),drag=useRef<{x:number;y:number;px:number;py:number}|null>(null);
 useEffect(()=>{fetch("/region.json").then(r=>{if(!r.ok)throw Error();return r.json()}).then(d=>{if(!Array.isArray(d)||!d.length)throw Error();setCountries(d as Country[])}).catch(()=>setError(true))},[]);
 useEffect(()=>{const el=svg.current;if(!el)return;const observer=new ResizeObserver(entries=>{const r=entries[0].contentRect;setUnitScale(1/Math.max(r.width/1000,r.height/850))});observer.observe(el);return()=>observer.disconnect()},[]);
 const markerScale=unitScale/zoom;
 const activeEvent=[...events,...newsPins].find(e=>e.id===selected);
 return <div className="map-frame"><div className="map-heading"><span>區域事件地圖</span><span>各標記附事件／報導日期</span></div>
 {activeEvent?<div className="map-selection"><span>{activeEvent.date} · {activeEvent.kind}</span><strong>{activeEvent.name}</strong><a href={activeEvent.url} target="_blank" rel="noopener noreferrer">{activeEvent.title} ↗</a><small>{activeEvent.precision}</small></div>:null}
 {error?<p className="map-error">底圖暫時無法載入，仍可從事件列表選擇報導。</p>:null}
 <svg ref={svg} className="geo-map" viewBox="0 0 1000 850" preserveAspectRatio="xMidYMid slice" role="group" aria-label="葉門、沙烏地阿拉伯與荷姆茲海峽事件地圖，可拖曳及使用按鈕縮放" onPointerDown={e=>{if((e.target as Element).closest('[data-marker]'))return;drag.current={x:e.clientX,y:e.clientY,px:pan.x,py:pan.y};e.currentTarget.setPointerCapture(e.pointerId)}} onPointerMove={e=>{if(!drag.current||!svg.current)return;const scale=unitScale;setPan({x:drag.current.px+(e.clientX-drag.current.x)*scale,y:drag.current.py+(e.clientY-drag.current.y)*scale})}} onPointerUp={()=>drag.current=null} onPointerCancel={()=>drag.current=null}>
 <defs><pattern id="grid" width="80" height="86" patternUnits="userSpaceOnUse"><path d="M 80 0 L 0 0 0 86" fill="none" stroke="#213247" strokeWidth=".5"/></pattern></defs><rect width="1000" height="850" fill="#0a1725"/><rect width="1000" height="850" fill="url(#grid)"/>
 <g transform={`translate(${pan.x+500*(1-zoom)},${pan.y+425*(1-zoom)}) scale(${zoom})`}>
 {countries.map(c=>{const polygons=c.geometry.type==="Polygon"?[c.geometry.coordinates as number[][][]]:c.geometry.coordinates as number[][][][];const d=polygons.map(p=>p.map(r=>r.map((xy,i)=>`${i?"L":"M"}${project(xy[0],xy[1]).join(",")}`).join(" ")+"Z").join(" ")).join(" ");return <path key={c.code} d={d} className={`country country-${c.code}`} vectorEffect="non-scaling-stroke" fillRule="evenodd"><title>{c.name}</title></path>})}
 {[["沙烏地阿拉伯",44.5,25.8],["葉 門",47.1,16.25],["阿曼",54.3,21],["伊朗",53.8,27.7],["阿拉伯聯合大公國",54.4,24.1],["厄利垂亞",37.4,15.5],["衣索比亞",37.8,11],["蘇丹",32.6,21],["埃及",32.8,27],["索馬利亞",49,9.8]].map(([name,lon,lat])=>{const [x,y]=project(Number(lon),Number(lat));return <text key={name} x={x} y={y} className="country-label" textAnchor="middle" style={{fontSize:18/zoom}}>{name}</text>})}
 <text x="185" y="350" className="sea-label" transform="rotate(43 185 350)">紅 海 · RED SEA</text><text x="575" y="740" className="sea-label">亞丁灣 · GULF OF ADEN</text><text x="875" y="165" className="sea-label" textAnchor="middle">波斯灣 · PERSIAN GULF</text>
 {[...events,...newsPins].map(e=>{const [x,y]=project(e.lon,e.lat),active=selected===e.id;return <g key={e.id} transform={`translate(${x},${y}) scale(${markerScale})`} data-marker="true" className={`event-marker ${e.type} ${active?"selected":""}`} role="button" tabIndex={0} aria-label={`${e.name}，${e.date}，${e.kind}。${e.precision}`} aria-pressed={active} onClick={()=>onSelect(e)} onKeyDown={k=>{if(k.key==="Enter"||k.key===" "){k.preventDefault();onSelect(e)}}}><title>{e.name + "：" + e.precision}</title><circle className="marker-hit" r="22" fill="transparent"/><circle className="marker-halo" r={e.type==="news"?27:active?20:14}/><circle className="marker-dot" r={e.type==="news"?12:active?7:5}/>{e.type!=="news"||!events.some(a=>a.name===e.name)?<><path className="marker-leader" d={`M ${e.label[0]<0?-10:10} ${e.label[1]>10?8:-4} L ${e.label[0]<0?e.label[0]+70:e.label[0]-5} ${e.label[1]-5}`}/><text x={e.label[0]} y={e.label[1]} className="marker-name">{e.id==="saudi"?"國家層級通報":e.name}</text></>:null}</g>})}
 </g></svg>
 <div className="map-tools"><Button size="icon" variant="outline" aria-label="放大地圖" disabled={zoom>=2.5} onClick={()=>setZoom(Math.min(2.5,zoom+.3))}><Plus/></Button><Button size="icon" variant="outline" aria-label="縮小地圖" disabled={zoom<=.7} onClick={()=>setZoom(Math.max(.7,zoom-.3))}><Minus/></Button><Button size="icon" variant="outline" aria-label="重設地圖視角" onClick={()=>{setZoom(1);setPan({x:0,y:0})}}><Maximize/></Button></div>
 <div className="map-legend"><span><i className="ground-dot"/>地面戰事</span><span><i className="sea-dot"/>海峽事件</span><span><i className="human-dot"/>人道影響</span><span><i className="region-dot"/>國家／省區通報</span><span><i className="news-dot"/>新聞提及</span></div>
 <div className="map-caption"><span><Move size={12}/> 拖曳地圖 · 點選標記查看來源</span><a href="https://www.naturalearthdata.com/" target="_blank" rel="noopener noreferrer">Natural Earth 底圖</a></div></div>
}

