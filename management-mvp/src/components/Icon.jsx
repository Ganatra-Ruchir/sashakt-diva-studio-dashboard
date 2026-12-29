import React from 'react';
// Small, consistent line icons for the administration UI. No network asset dependencies.
const shapes={
 monitor:<><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/></>,
 building:<><path d="M3 21h18M6 21V8l6-5 6 5v13M9 9h.01M15 9h.01M9 13h.01M15 13h.01M9 17h.01M15 17h.01M12 17v4"/></>,
 people:<><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/><circle cx="9" cy="7" r="4"/></>,
 calendar:<><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></>,
 checkCalendar:<><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M9 15l2 2 4-4"/></>,
 layers:<><path d="m12 3 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 16l9 5 9-5"/></>,
 chart:<><path d="M3 21h18M5 21V12h3v9M11 21V8h3v13M17 21V3h3v18"/></>,
 shield:<><path d="M12 22s8-3.4 8-10V5l-8-3-8 3v7c0 6.6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/></>,
 grid:<><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></>,
 box:<><path d="m12 3 9 5v8l-9 5-9-5V8l9-5ZM3 8l9 5 9-5M12 13v8M7.5 5.5l9 5"/></>,
 refresh:<><path d="M20 7v5h-5M4 17v-5h5M5 9a7.5 7.5 0 0 1 13-3l2 3M19 15a7.5 7.5 0 0 1-13 3l-2-3"/></>,
 lock:<><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></>,
 logout:<><path d="M10 17l5-5-5-5M15 12H3M14 3h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5"/></>,
 menu:<><path d="M4 6h16M4 12h16M4 18h16"/></>,
 close:<><path d="m6 6 12 12M18 6 6 18"/></>,
 right:<path d="m9 18 6-6-6-6"/>,
 left:<path d="m15 18-6-6 6-6"/>,
 arrow:<path d="M7 17 17 7M7 7h10v10"/>,
 plus:<path d="M12 5v14M5 12h14"/>,
 download:<><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></>,
 alert:<><path d="M12 3 2 21h20L12 3ZM12 9v4M12 17h.01"/></>,
 check:<path d="m5 12 4 4L19 6"/>,
 rupee:<><path d="M5 5h14M5 9h14M5 5h5a5 5 0 0 1 0 10H5l9 6"/></>,
 eye:<><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/></>,
 eyeOff:<><path d="M3 4l18 16M2 12s1.7-3 5-4.5M11 6h1c6.5 0 10 6 10 6s-1.1 1.8-3.3 3.5M6 16.5A10 10 0 0 0 12 18c1 0 2-.1 3-.5"/></>
};
export default function Icon({name,size=20,className=''}){return <svg className={'ui-icon '+className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{shapes[name]||shapes.grid}</svg>}
