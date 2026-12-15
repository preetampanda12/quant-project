import { Area, Bar, CartesianGrid, ComposedChart, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatIst, formatNumber } from '../services/api';

const axis = { fill: '#6f7b89', fontSize: 10, fontFamily: 'JetBrains Mono' };
const tooltipStyle = { background: '#0d1218', border: '1px solid #27323d', borderRadius: 7, fontSize: 11 };

export function PriceOiChart({ data }: { data: Array<{ timestamp: string; price: number | null; oi: number | null }> }) {
  return <div className="h-[320px] w-full" data-testid="price-oi-chart"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={data} margin={{ top: 12, right: 6, left: 0, bottom: 0 }}>
    <defs><linearGradient id="priceFill" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#39a9ff" stopOpacity={.2}/><stop offset="95%" stopColor="#39a9ff" stopOpacity={0}/></linearGradient></defs>
    <CartesianGrid stroke="#1b242d" strokeDasharray="3 4" vertical={false} />
    <XAxis dataKey="timestamp" tick={axis} tickFormatter={(value) => formatIst(value).slice(0, 5)} minTickGap={45} axisLine={false} tickLine={false} />
    <YAxis yAxisId="price" tick={axis} tickFormatter={(value) => `$${formatNumber(value, { notation: 'compact' })}`} axisLine={false} tickLine={false} width={62} domain={['auto', 'auto']} />
    <YAxis yAxisId="oi" orientation="right" tick={axis} tickFormatter={(value) => formatNumber(value, { notation: 'compact' })} axisLine={false} tickLine={false} width={54} domain={['auto', 'auto']} />
    <Tooltip contentStyle={tooltipStyle} labelFormatter={(value) => formatIst(String(value), true)} formatter={(value, name) => [formatNumber(Number(value), { maximumFractionDigits: 4 }), name === 'price' ? 'ETH price' : 'Open interest']} />
    <Legend wrapperStyle={{ fontSize: 11, color: '#7e8a99', paddingTop: 12 }} />
    <Area yAxisId="price" type="monotone" dataKey="price" name="ETH price" stroke="#39a9ff" strokeWidth={1.8} fill="url(#priceFill)" connectNulls />
    <Line yAxisId="oi" type="monotone" dataKey="oi" name="Open interest" stroke="#37d4e8" strokeWidth={1.5} dot={false} connectNulls />
  </ComposedChart></ResponsiveContainer></div>;
}

export function PriceCvdChart({ data }: { data: Array<{ timestamp: string; price: number | null; cvd: number | null }> }) {
  return <div className="h-[330px] w-full" data-testid="price-cvd-chart"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={data} margin={{ top: 12, right: 6, left: 0, bottom: 0 }}>
    <CartesianGrid stroke="#1b242d" strokeDasharray="3 4" vertical={false} /><ReferenceLine yAxisId="cvd" y={0} stroke="#46515c" />
    <XAxis dataKey="timestamp" tick={axis} tickFormatter={(value) => formatIst(value).slice(0, 5)} minTickGap={45} axisLine={false} tickLine={false} />
    <YAxis yAxisId="price" tick={axis} tickFormatter={(value) => `$${formatNumber(value, { notation: 'compact' })}`} width={62} axisLine={false} tickLine={false} domain={['auto', 'auto']} />
    <YAxis yAxisId="cvd" orientation="right" tick={axis} tickFormatter={(value) => formatNumber(value, { notation: 'compact' })} width={54} axisLine={false} tickLine={false} />
    <Tooltip contentStyle={tooltipStyle} labelFormatter={(value) => formatIst(String(value), true)} formatter={(value, name) => [formatNumber(Number(value), { maximumFractionDigits: 4 }), name]} />
    <Legend wrapperStyle={{ fontSize: 11, color: '#7e8a99', paddingTop: 12 }} />
    <Line yAxisId="price" dataKey="price" name="ETH price" stroke="#39a9ff" strokeWidth={1.7} dot={false} connectNulls />
    <Area yAxisId="cvd" dataKey="cvd" name="Aggregated Taker CVD" stroke="#37d4e8" fill="#37d4e8" fillOpacity={.12} strokeWidth={1.6} connectNulls />
  </ComposedChart></ResponsiveContainer></div>;
}

export function TakerBars({ data }: { data: Array<{ timestamp: string; buy: number; sell: number }> }) {
  return <div className="h-[260px] w-full"><ResponsiveContainer><ComposedChart data={data}><CartesianGrid stroke="#1b242d" strokeDasharray="3 4" vertical={false}/><XAxis dataKey="timestamp" tick={axis} tickFormatter={(v) => formatIst(v).slice(0,5)} minTickGap={50} axisLine={false} tickLine={false}/><YAxis tick={axis} tickFormatter={(v) => formatNumber(v,{notation:'compact'})} axisLine={false} tickLine={false}/><Tooltip contentStyle={tooltipStyle} labelFormatter={(v)=>formatIst(String(v),true)}/><Bar dataKey="buy" name="Taker buy" fill="#2dcd91" opacity={.75}/><Bar dataKey="sell" name="Taker sell" fill="#f05b67" opacity={.7}/></ComposedChart></ResponsiveContainer></div>;
}

export function ImbalanceChart({ data }: { data: Array<{ timestamp: string; imbalance: number | null }> }) {
  return <div className="h-[300px] w-full"><ResponsiveContainer><ComposedChart data={data}><CartesianGrid stroke="#1b242d" strokeDasharray="3 4" vertical={false}/><XAxis dataKey="timestamp" tick={axis} tickFormatter={(v)=>formatIst(v).slice(0,5)} minTickGap={50} axisLine={false} tickLine={false}/><YAxis domain={[-1,1]} tick={axis} tickFormatter={(v)=>v.toFixed(1)} axisLine={false} tickLine={false}/><ReferenceLine y={0} stroke="#46515c"/><Tooltip contentStyle={tooltipStyle} labelFormatter={(v)=>formatIst(String(v),true)} formatter={(v)=>[Number(v).toFixed(4),'OBI']}/><Area dataKey="imbalance" name="Order-book imbalance" stroke="#39a9ff" fill="#39a9ff" fillOpacity={.12} connectNulls/></ComposedChart></ResponsiveContainer></div>;
}

export function PositioningRatioChart({ data }: { data: Array<{ timestamp: string; topRatio: number | null; globalRatio: number | null }> }) {
  return <div className="h-[330px] w-full" data-testid="positioning-ratio-chart">
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={data} margin={{ top: 12, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="#1b242d" strokeDasharray="3 4" vertical={false} />
        <ReferenceLine y={1.0} stroke="#46515c" strokeDasharray="2 2" label={{ value: '1.0 Balanced', fill: '#6f7b89', fontSize: 10, position: 'right' }} />
        <XAxis dataKey="timestamp" tick={axis} tickFormatter={(value) => formatIst(value).slice(0, 5)} minTickGap={45} axisLine={false} tickLine={false} />
        <YAxis tick={axis} tickFormatter={(value) => value.toFixed(2)} width={45} axisLine={false} tickLine={false} domain={['auto', 'auto']} />
        <Tooltip contentStyle={tooltipStyle} labelFormatter={(value) => formatIst(String(value), true)} formatter={(value, name) => [Number(value).toFixed(4), name]} />
        <Legend wrapperStyle={{ fontSize: 11, color: '#7e8a99', paddingTop: 12 }} />
        <Line type="monotone" dataKey="topRatio" name="Top Trader L/S (Whales)" stroke="#8b5cf6" strokeWidth={2} dot={false} connectNulls />
        <Line type="monotone" dataKey="globalRatio" name="Global Account L/S (Retail)" stroke="#f59e0b" strokeWidth={1.7} strokeDasharray="4 3" dot={false} connectNulls />
      </ComposedChart>
    </ResponsiveContainer>
  </div>;
}

export function LiquidationBarsChart({ data }: { data: Array<{ timestamp: string; longUsd: number; shortUsd: number }> }) {
  return <div className="h-[300px] w-full" data-testid="liquidation-bars-chart">
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={data} margin={{ top: 12, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="#1b242d" strokeDasharray="3 4" vertical={false} />
        <XAxis dataKey="timestamp" tick={axis} tickFormatter={(v) => formatIst(v).slice(0, 5)} minTickGap={50} axisLine={false} tickLine={false} />
        <YAxis tick={axis} tickFormatter={(v) => `$${formatNumber(v, { notation: 'compact' })}`} width={62} axisLine={false} tickLine={false} />
        <Tooltip contentStyle={tooltipStyle} labelFormatter={(v) => formatIst(String(v), true)} formatter={(v, name) => [`$${formatNumber(Number(v))}`, name]} />
        <Legend wrapperStyle={{ fontSize: 11, color: '#7e8a99', paddingTop: 12 }} />
        <Bar dataKey="longUsd" name="Long Liquidations (Forced Sell)" fill="#f05b67" opacity={0.85} />
        <Bar dataKey="shortUsd" name="Short Liquidations (Forced Buy)" fill="#2dcd91" opacity={0.85} />
      </ComposedChart>
    </ResponsiveContainer>
  </div>;
}
