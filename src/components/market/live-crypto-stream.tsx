"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { browserSaveDataEnabled } from "@/modules/market-data/browser-network-preference";
import {
  decideLiveMarketStreamConnection,
  type LiveMarketStreamConnectionDecision
} from "@/modules/market-data/live-market-stream-policy";
import styles from "./live-crypto-stream.module.css";

type ObservableNetworkConnection={
  readonly saveData?:boolean;
  addEventListener?(type:"change",listener:()=>void):void;
  removeEventListener?(type:"change",listener:()=>void):void;
};
type BrowserNavigatorWithConnection=Navigator&{readonly connection?:ObservableNetworkConnection};
type Level={price:number;qty:number};
type Ticker={last:number;bid:number;ask:number;changePercent:number;timestamp:string};
type Depth={
  bids:Level[];asks:Level[];spread:number|null;spreadPercent:number|null;timestamp:string;
  integrity:"rest-snapshot"|"crc32-verified";checksum?:number;
};

function usd(value:number|null|undefined){
  if(value===null||value===undefined||!Number.isFinite(value))return "Unavailable";
  return new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:value<1?5:2}).format(value);
}
function qty(value:number){return new Intl.NumberFormat("en-US",{notation:"compact",maximumFractionDigits:3}).format(value);}
function safeTicker(value:unknown):Ticker|null{
  if(!value||typeof value!=="object"||Array.isArray(value))return null;
  const row=value as Record<string,unknown>;
  const nums=["last","bid","ask","changePercent"].map(k=>typeof row[k]==="number"&&Number.isFinite(row[k])?row[k] as number:null);
  return nums.every(v=>v!==null)&&typeof row.timestamp==="string"
    ?{last:nums[0]!,bid:nums[1]!,ask:nums[2]!,changePercent:nums[3]!,timestamp:row.timestamp}:null;
}
function safeLevels(value:unknown):Level[]|null{
  if(!Array.isArray(value)||value.length>5)return null;
  const levels:Level[]=[];
  for(const raw of value){
    if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
    const row=raw as Record<string,unknown>;
    if(typeof row.price!=="number"||!Number.isFinite(row.price)||row.price<=0||
       typeof row.qty!=="number"||!Number.isFinite(row.qty)||row.qty<0)return null;
    levels.push({price:row.price,qty:row.qty});
  }
  return levels;
}

export function LiveCryptoStream({
  symbol,base,enabled,initialLast,initialBid,initialAsk,initialChangePercent,initialBids,initialAsks
}:{
  symbol:string;base:string;enabled:boolean;
  initialLast:number|null;initialBid:number|null;initialAsk:number|null;initialChangePercent:number|null;
  initialBids:Level[];initialAsks:Level[];
}){
  const [saveData,setSaveData]=useState(false);
  const [clientPolicyReady,setClientPolicyReady]=useState(false);
  const [userRequestedSymbol,setUserRequestedSymbol]=useState<string|null>(null);
  const [status,setStatus]=useState(enabled?"checking":"isolated");
  const [detail,setDetail]=useState(enabled?"Checking browser network preference.":"Streaming disabled in isolated rehearsal.");
  const [ticker,setTicker]=useState<Ticker|null>(
    initialLast!==null&&initialBid!==null&&initialAsk!==null&&initialChangePercent!==null
      ?{last:initialLast,bid:initialBid,ask:initialAsk,changePercent:initialChangePercent,timestamp:new Date().toISOString()}:null
  );
  const [depth,setDepth]=useState<Depth|null>(
    initialBids.length||initialAsks.length
      ?{bids:initialBids,asks:initialAsks,spread:null,spreadPercent:null,timestamp:new Date().toISOString(),integrity:"rest-snapshot"}
      :null
  );
  const retryRef=useRef<number|null>(null);
  const stoppedRef=useRef(false);

  const userRequested=userRequestedSymbol===symbol;
  const connectionDecision:LiveMarketStreamConnectionDecision=useMemo(
    ()=>decideLiveMarketStreamConnection({
      enabled,
      clientPolicyReady,
      saveData,
      userRequested
    }),
    [clientPolicyReady,enabled,saveData,userRequested]
  );

  useEffect(()=>{
    setUserRequestedSymbol(null);
    if(!enabled){
      setSaveData(false);
      setClientPolicyReady(true);
      return;
    }

    const browserNavigator=navigator as BrowserNavigatorWithConnection;
    const connection=browserNavigator.connection;
    const refresh=()=>{
      setSaveData(browserSaveDataEnabled(browserNavigator));
      setClientPolicyReady(true);
    };
    refresh();
    connection?.addEventListener?.("change",refresh);
    return()=>connection?.removeEventListener?.("change",refresh);
  },[enabled,symbol]);

  useEffect(()=>{
    if(connectionDecision!=="connect"){
      stoppedRef.current=true;
      if(retryRef.current!==null){
        window.clearTimeout(retryRef.current);
        retryRef.current=null;
      }
      if(connectionDecision==="disabled"){
        setStatus("isolated");
        setDetail("Streaming disabled in isolated rehearsal.");
      }else if(connectionDecision==="checking_network"){
        setStatus("checking");
        setDetail("Checking browser network preference.");
      }else{
        setStatus("deferred");
        setDetail("Data Saver is on. Live streaming is paused; the REST snapshot remains available.");
      }
      return;
    }

    stoppedRef.current=false;
    let socket:WebSocket|null=null;
    let attempt=0;
    const delays=[1000,2000,5000,10000,30000];
    const connect=()=>{
      if(stoppedRef.current)return;
      setStatus(attempt===0?"connecting":"reconnecting");
      const scheme=window.location.protocol==="https:"?"wss:":"ws:";
      socket=new WebSocket(scheme+"//"+window.location.host+"/api/market-stream?symbol="+encodeURIComponent(symbol),"nivedge-market-v1");
      socket.onopen=()=>{attempt=0;setStatus("live");setDetail("Shared Kraken WebSocket connected.");};
      socket.onmessage=(event)=>{
        if(typeof event.data!=="string"||event.data.length>262144)return;
        let message:Record<string,unknown>;
        try{message=JSON.parse(event.data) as Record<string,unknown>;}catch{return;}
        if(message.type==="stream_status"&&typeof message.state==="string"){
          setStatus(message.state);
          if(typeof message.detail==="string")setDetail(message.detail);
          return;
        }
        if(message.type==="ticker"){
          const next=safeTicker(message); if(next)setTicker(next); return;
        }
        if(message.type==="depth"){
          const bids=safeLevels(message.bids),asks=safeLevels(message.asks);
          if(!bids||!asks||typeof message.timestamp!=="string"||
             message.integrity!=="crc32-verified"||
             typeof message.checksum!=="number"||!Number.isSafeInteger(message.checksum))return;
          const spread=typeof message.spread==="number"&&Number.isFinite(message.spread)?message.spread:null;
          const spreadPercent=typeof message.spreadPercent==="number"&&Number.isFinite(message.spreadPercent)?message.spreadPercent:null;
          setDepth({
            bids,asks,spread,spreadPercent,timestamp:message.timestamp,
            integrity:"crc32-verified",checksum:message.checksum
          });
        }
      };
      socket.onerror=()=>{setStatus("degraded");setDetail("Live stream transport error.");};
      socket.onclose=()=>{
        if(stoppedRef.current)return;
        setStatus("reconnecting");
        setDetail("Stream disconnected; retrying automatically.");
        const delay=delays[Math.min(attempt,delays.length-1)]; attempt++;
        retryRef.current=window.setTimeout(()=>{
          retryRef.current=null;
          connect();
        },delay);
      };
    };
    connect();
    return()=>{
      stoppedRef.current=true;
      if(retryRef.current!==null){
        window.clearTimeout(retryRef.current);
        retryRef.current=null;
      }
      socket?.close(1000,"page_closed");
    };
  },[connectionDecision,symbol]);

  const spreadLabel=useMemo(()=>depth?.spread===null||depth?.spread===undefined?"—":usd(depth.spread),[depth]);
  const changeLabel=ticker?(ticker.changePercent>=0?"+":"")+ticker.changePercent.toFixed(2)+"%":"Waiting for tick";
  return <section className={styles.panel} aria-labelledby="live-stream-title">
    <header>
      <div>
        <p>Live provider stream</p>
        <h2 id="live-stream-title">{symbol} real-time tape</h2>
      </div>
      <div className={styles.status} data-state={status} aria-live="polite">
        <span aria-hidden="true" />
        <strong>{status==="live"?"Live":status==="isolated"?"Disabled":status==="deferred"?"Paused":status==="checking"?"Checking":status==="reconnecting"?"Reconnecting":"Connecting"}</strong>
        <small>{detail}</small>
        {connectionDecision==="deferred_save_data"?(
          <button
            className={styles.streamAction}
            type="button"
            onClick={()=>setUserRequestedSymbol(symbol)}
          >
            Start live stream
          </button>
        ):null}
      </div>
    </header>
    <div className={styles.tape}>
      <div><span>Last</span><strong>{usd(ticker?.last)}</strong><small>{changeLabel}</small></div>
      <div><span>Bid</span><strong>{usd(ticker?.bid)}</strong></div>
      <div><span>Ask</span><strong>{usd(ticker?.ask)}</strong></div>
      <div><span>Spread</span><strong>{spreadLabel}</strong><small>{depth?.spreadPercent!==null&&depth?.spreadPercent!==undefined?depth.spreadPercent.toFixed(4)+"%":"—"}</small></div>
    </div>
    <div className={styles.books}>
      <div><h3>Live bids</h3><table><thead><tr><th>Price</th><th>Qty</th></tr></thead><tbody>
        {depth?.bids.length?depth.bids.map((level,index)=><tr key={"b"+index+level.price}><td>{usd(level.price)}</td><td>{qty(level.qty)} {base}</td></tr>):<tr><td colSpan={2}>Waiting for depth…</td></tr>}
      </tbody></table></div>
      <div><h3>Live asks</h3><table><thead><tr><th>Price</th><th>Qty</th></tr></thead><tbody>
        {depth?.asks.length?depth.asks.map((level,index)=><tr key={"a"+index+level.price}><td>{usd(level.price)}</td><td>{qty(level.qty)} {base}</td></tr>):<tr><td colSpan={2}>Waiting for depth…</td></tr>}
      </tbody></table></div>
    </div>
    <footer>
      {connectionDecision==="deferred_save_data"
        ?"REST snapshot retained · continuous WebSocket paused by Data Saver · choose Start live stream to override for this page"
        :`Kraken Spot WebSocket v2 · ${depth?.integrity==="crc32-verified" ? "live L2 depth CRC32 verified" : "REST depth shown while live integrity initializes"} · shared server-side stream · no private exchange credential`}
    </footer>
  </section>;
}
