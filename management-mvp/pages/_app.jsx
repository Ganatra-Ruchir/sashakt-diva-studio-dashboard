import React from 'react';
import Head from 'next/head';
import {SessionProvider} from '../src/client/session';
import '../styles/global.css';
import '../styles/admin.css';
export default function App({Component,pageProps}){return <><Head><title>Diva Studio Management</title><meta name="viewport" content="width=device-width, initial-scale=1"/><meta name="robots" content="noindex,nofollow"/></Head><SessionProvider><Component {...pageProps}/></SessionProvider></>}
