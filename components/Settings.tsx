import { useEffect, useRef, useState } from "react";
import Icon from "@/components/Icon";

// Accent colors for the dark and light themes. The chosen one replaces --blue (see globals.css).
export const accents = {
  blue:   {dark:"#84adff", light:"#3465bc"},
  green:  {dark:"#7fcf9a", light:"#2f7d4f"},
  purple: {dark:"#b79cff", light:"#6a4bc4"},
  orange: {dark:"#f0a35e", light:"#b25e12"},
  pink:   {dark:"#f28bb8", light:"#b33a74"},
};
export type Accent = keyof typeof accents;

/** Gear button in the header with a dropdown for dark/light mode and the color theme. */
export default function Settings({light,setLight,accent,setAccent}:
  {light:boolean;setLight:(light:boolean)=>void;accent:Accent;setAccent:(a:Accent)=>void}) {
  const [open,setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if (!open) return;
    const outside = (e:PointerEvent)=>{ if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const escape = (e:KeyboardEvent)=>{ if (e.key==="Escape") setOpen(false); };
    document.addEventListener("pointerdown",outside);
    document.addEventListener("keydown",escape);
    return ()=>{ document.removeEventListener("pointerdown",outside); document.removeEventListener("keydown",escape); };
  },[open]);
  return <div className="settings" ref={box}>
    <button aria-label="Settings" title="Settings" aria-expanded={open} onClick={()=>setOpen(!open)}>
      <Icon name="settings" size={18} place="solo"/>
    </button>
    {open && <div className="settings-menu">
      <h3>Mode</h3>
      <div className="settings-modes">
        <button aria-pressed={!light} onClick={()=>setLight(false)}><Icon name="moon"/>dark</button>
        <button aria-pressed={light} onClick={()=>setLight(true)}><Icon name="sun"/>light</button>
      </div>
      <h3>Color</h3>
      <div className="settings-colors" role="group" aria-label="Color theme">
        {(Object.keys(accents) as Accent[]).map(a=><button key={a} className="swatch" aria-label={a} title={a}
          aria-pressed={a===accent} style={{background:accents[a][light?"light":"dark"]}} onClick={()=>setAccent(a)}/>)}
      </div>
    </div>}
  </div>;
}
