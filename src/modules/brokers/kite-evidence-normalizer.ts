import { requireIso8601Timestamp } from "../../domain/validation";

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const providerId = /^[A-Za-z0-9._-]{1,80}$/;
const maxRows = 2000;
const istOffset = 19_800_000;
export const kiteEvidenceMethodology = "kite-equity-daily-evidence-v1";
type Market = "NSE" | "BSE";
type Side = "buy" | "sell";
type Order = {orderId:string; exchangeOrderId:string|null; market:Market; symbol:string; instrumentToken:number;
  side:Side; product:string; quantity:number; reportedFilledQuantity:number; status:"complete"|"cancelled"|"rejected"|"open"|"other"};
type Trade = {tradeId:string; orderId:string; exchangeOrderId:string; market:Market; symbol:string; instrumentToken:number;
  side:Side; product:string; quantity:number; fillPricePaise:number; filledAt:string};

export interface KiteEvidenceScope {
  readonly connectionId:string;
  readonly ownerId:string;
  readonly capturedAt:string;
  readonly tradingDate:string;
  readonly sourceReference:string;
}
function object(value:unknown):Record<string,unknown>{
  if(!value||typeof value!=="object"||Array.isArray(value))throw new TypeError("Invalid evidence record.");
  return value as Record<string,unknown>;
}
function identifier(value:unknown):string{
  if(typeof value!=="string"||!providerId.test(value))throw new TypeError("Invalid provider reference.");
  return value;
}
function quantity(value:unknown,min=1):number{
  if(typeof value!=="number"||!Number.isSafeInteger(value)||value<min||value>1_000_000_000)throw new TypeError("Invalid evidence quantity.");
  return value;
}
function token(value:unknown):number{
  const n=typeof value==="string"&&/^\d{1,10}$/.test(value)?Number(value):value;
  if(typeof n!=="number"||!Number.isSafeInteger(n)||n<1||n>0xffffffff)throw new TypeError("Invalid instrument token.");
  return n;
}
function identity(row:Record<string,unknown>){
  const market=row.exchange;
  if(market!=="NSE"&&market!=="BSE")throw new TypeError("Only equity market evidence is supported by this version.");
  const symbol=row.tradingsymbol;
  if(typeof symbol!=="string"||!/^[A-Z0-9][A-Z0-9._&-]{0,39}$/.test(symbol))throw new TypeError("Invalid evidence symbol.");
  const side=row.transaction_type==="BUY"?"buy":row.transaction_type==="SELL"?"sell":null;
  if(side===null)throw new TypeError("Invalid evidence direction.");
  const product=row.product;
  if(product!=="CNC"&&product!=="MIS")throw new TypeError("Unsupported equity product.");
  return {market:market as Market,symbol,instrumentToken:token(row.instrument_token),side:side as Side,product};
}
function status(value:unknown):Order["status"]{
  if(typeof value!=="string"||value.length<1||value.length>80)throw new TypeError("Invalid order status.");
  switch(value){case "COMPLETE":return "complete";case "CANCELLED":return "cancelled";case "REJECTED":return "rejected";case "OPEN":return "open";default:return "other";}
}
function pricePaise(value:unknown):number{
  if(typeof value!=="number"||!Number.isFinite(value)||value<=0||value>1_000_000_000)throw new TypeError("Invalid fill price.");
  const scaled=value*100,rounded=Math.round(scaled);
  if(!Number.isSafeInteger(rounded)||rounded<1||Math.abs(scaled-rounded)>1e-6)throw new TypeError("Fill price is not representable in paise.");
  return rounded;
}
function fillTime(value:unknown,date:string,capturedMs:number):string{
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)||value.slice(0,10)!==date)throw new TypeError("Invalid or out-of-window fill timestamp.");
  const ms=Date.parse(requireIso8601Timestamp(value.replace(" ","T")+"+05:30","fill_timestamp"));
  if(ms>capturedMs||new Date(ms+istOffset).toISOString().slice(0,19).replace("T"," ")!==value)throw new TypeError("Invalid or future fill timestamp.");
  return new Date(ms).toISOString();
}
function rows(value:unknown):readonly unknown[]{
  const envelope=object(value);
  if(envelope.status!=="success"||!Array.isArray(envelope.data)||envelope.data.length>maxRows)throw new TypeError("Incomplete provider response.");
  return Array.from(envelope.data);
}
function insertExact<T>(map:Map<string,T>,key:string,value:T){
  const prior=map.get(key);
  if(prior&&JSON.stringify(prior)!==JSON.stringify(value))throw new TypeError("Conflicting duplicate provider identity.");
  if(!prior)map.set(key,value);
}
const compare=(a:string,b:string)=>a<b?-1:a>b?1:0;

/** Pure read-evidence normalization. A trusted caller must authenticate the broker account,
 * bind the connection/owner and establish actual rights and completeness before persistence.
 * This routine never fetches, stores, scores, or publishes any evidence.
 */
export async function normalizeKiteEquityEvidence(scope:KiteEvidenceScope,orderResponse:unknown,tradeResponse:unknown){
  if(typeof scope.connectionId!=="string"||!uuid.test(scope.connectionId)||typeof scope.ownerId!=="string"||!uuid.test(scope.ownerId)||
    typeof scope.sourceReference!=="string"||!providerId.test(scope.sourceReference)||typeof scope.tradingDate!=="string"||
    !/^\d{4}-\d{2}-\d{2}$/.test(scope.tradingDate))throw new TypeError("Invalid evidence scope.");
  const capturedAt=requireIso8601Timestamp(scope.capturedAt,"capturedAt");
  const boundScope={ownerId:scope.ownerId,connectionId:scope.connectionId,tradingDate:scope.tradingDate,sourceReference:scope.sourceReference,capturedAt};
  const capturedMs=Date.parse(capturedAt);
  if(new Date(capturedMs+istOffset).toISOString().slice(0,10)!==scope.tradingDate)throw new TypeError("Capture is outside the declared exchange day.");
  const orders=new Map<string,Order>(),trades=new Map<string,Trade>();
  const rawOrders=rows(orderResponse),rawTrades=rows(tradeResponse);
  for(const item of rawOrders){
    const r=object(item),orderId=identifier(r.order_id);
    const order:Order={orderId,exchangeOrderId:r.exchange_order_id===null?null:identifier(r.exchange_order_id),...identity(r),
      quantity:quantity(r.quantity),reportedFilledQuantity:quantity(r.filled_quantity,0),status:status(r.status)};
    if(order.reportedFilledQuantity>order.quantity||(order.status==="complete"&&order.reportedFilledQuantity!==order.quantity)||
      (order.status==="rejected"&&order.reportedFilledQuantity!==0)||(order.reportedFilledQuantity>0&&order.exchangeOrderId===null))throw new TypeError("Impossible order fill quantities.");
    insertExact(orders,orderId,order);
  }
  for(const item of rawTrades){
    const r=object(item),tradeId=identifier(r.trade_id),orderId=identifier(r.order_id);
    const trade:Trade={tradeId,orderId,exchangeOrderId:identifier(r.exchange_order_id),...identity(r),quantity:quantity(r.quantity),
      fillPricePaise:pricePaise(r.average_price),filledAt:fillTime(r.fill_timestamp,boundScope.tradingDate,capturedMs)};
    // Some provider descriptions call the filled quantity "filled". If both fields
    // appear they must agree; no field is guessed when quantity is absent.
    if(r.filled!==undefined&&quantity(r.filled)!==trade.quantity)throw new TypeError("Conflicting fill quantity fields.");
    const order=orders.get(orderId);
    if(!order||order.exchangeOrderId!==trade.exchangeOrderId||order.market!==trade.market||order.symbol!==trade.symbol||
      order.instrumentToken!==trade.instrumentToken||order.side!==trade.side||order.product!==trade.product)throw new TypeError("Trade is not bound to its order identity.");
    insertExact(trades,trade.market+":"+trade.tradeId,trade);
  }
  const normalizedOrders=[...orders.values()].sort((a,b)=>compare(a.orderId,b.orderId));
  const normalizedTrades=[...trades.values()].sort((a,b)=>compare(a.market+":"+a.tradeId,b.market+":"+b.tradeId));
  const sums=new Map<string,number>();
  for(const trade of normalizedTrades)sums.set(trade.orderId,(sums.get(trade.orderId)??0)+trade.quantity);
  const reconciliation=normalizedOrders.map(order=>{
    const evidencedQuantity=sums.get(order.orderId)??0;
    if(evidencedQuantity>order.reportedFilledQuantity)throw new TypeError("Trade quantity exceeds reported fills.");
    return {orderId:order.orderId,reportedFilledQuantity:order.reportedFilledQuantity,evidencedQuantity,
      status:evidencedQuantity===order.reportedFilledQuantity?"quantity_matched":"incomplete" as const};
  });
  const digestInput=[kiteEvidenceMethodology,boundScope.ownerId,boundScope.connectionId,boundScope.tradingDate,boundScope.sourceReference,capturedAt,
    normalizedOrders,normalizedTrades];
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(digestInput))))).map(b=>b.toString(16).padStart(2,"0")).join("");
  const filledOrders=reconciliation.filter(r=>r.reportedFilledQuantity>0);
  return {methodologyVersion:kiteEvidenceMethodology,provider:"zerodha_kite" as const,scope:boundScope,
    digest:hash,orders:normalizedOrders,trades:normalizedTrades,reconciliation,
    duplicateOrderRows:rawOrders.length-orders.size,duplicateTradeRows:rawTrades.length-trades.size,
    coverage:{reportedFilledOrders:filledOrders.length,quantityMatchedFilledOrders:filledOrders.filter(r=>r.status==="quantity_matched").length},
    sourceCoverage:"unknown" as const,publicPerformanceAllowed:false as const};
}
