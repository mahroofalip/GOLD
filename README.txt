AURUM GOLD DESK — FRESH GOLD-ONLY APP

This is a clean replacement project. It does not reuse the old app files.
It is a read-only market dashboard for Valetax MT5 Gold symbol XAUUSD.vxc.

REQUIREMENTS
- Windows 10/11
- Node.js LTS installed
- MetaTrader 5 desktop
- Valetax demo account recommended for initial testing

START THE APP
1. Extract this ZIP into a new folder.
2. Double-click START-WINDOWS.bat.
3. Keep the black command window open.
4. Open http://127.0.0.1:3030 in Chrome.

CONNECT MT5
1. In MT5, open File > Open Data Folder.
2. Open MQL5 > Experts.
3. Copy mt5-bridge/AurumGoldBridge.mq5 into that folder.
4. Open MetaEditor, open AurumGoldBridge.mq5 and press F7 to compile.
5. In MT5 open Tools > Options > Expert Advisors.
6. Enable "Allow WebRequest for listed URL".
7. Add exactly: http://127.0.0.1:3030
8. Attach AurumGoldBridge to one chart.
9. In EA Inputs confirm GoldSymbol is XAUUSD.vxc.
10. Make sure Algo Trading / Allow algorithmic trading is enabled for this read-only bridge.

WHAT YOU SHOULD SEE
- LIVE MT5 when a recent broker snapshot is arriving.
- STALE if no snapshot has arrived for more than 25 seconds.
- WAITING FOR MT5 before the first snapshot.
- Price, bid/ask, spread and candles from the bridge.
- 1m, 5m, 15m and 1h chart selection.
- Session high/low calculated from the currently selected timeframe's loaded candles.
- Risk calculator for manual planning only.

IMPORTANT
- This app does not place trades and contains no auto-trading feature.
- The chart uses broker candles and a simple built-in canvas renderer.
- Risk calculator lot estimate is approximate. Verify contract size, tick value, lot step and minimum volume in Valetax MT5 before using it.
- The bridge is provided as source code. It has not been compiled in your MetaEditor or tested against your live Valetax terminal here.
- Test on a demo account first. Never assume a displayed price or calculated lot size guarantees execution or outcome.
- Do not run multiple copies of the bridge at the same time.


NEW CHART TOOLS
- Volume profile overlay: horizontal histogram across the loaded chart range, plus estimated POC and 70% value area (VAH/VAL).
- The histogram is an approximation: MT5 candle tick volume is spread across each candle's high-low range. It is not true exchange volume-at-price or a broker-provided order-flow feed.
- Smart-money-style setup radar checks for a liquidity sweep and reclaim, a local structure break, a three-candle fair-value-gap candidate, a displacement candle and above-average tick volume.
- The scanner gives a confluence score, not a prediction. A high score is not proof of banks, institutions or "big players" trading, and it is not a guaranteed entry.
- Entry, invalidation and 2R values are reference calculations only. Confirm candle close, spread, session, broker contract details and risk manually. The app never sends orders.


SMART MONEY-STYLE SIGNAL PLAYBOOK
- Added a visual 5-step playbook: liquidity sweep/reclaim -> displacement -> structure shift -> FVG candidate -> execution plan.
- Decision output is BUY, SELL or WAIT. It only shows BUY/SELL if score >= 80/100 and the liquidity sweep, structure break and displacement checks all pass. Otherwise it displays WAIT.
- This is a heuristic pattern scanner on candles, not an institutional order-flow detector. It cannot know what banks, funds or "big players" are doing.
- A signal is not a recommendation or guarantee. Use demo only while evaluating; confirm context, spread, news, candle close and position sizing manually.
- The app remains read-only and does not place orders.

SOUND ALERTS
- Sound controls are included for BUY, SELL, WAIT, setup-forming and stale-feed events.
- Choose different tones (chime, bell, sonar, double beep, siren, soft tone) or mute each event independently.
- Click Enable sounds once after opening the app; browsers require a user gesture before playing audio.
- Use each Test button to preview its selected sound. Adjust the volume slider.
- Alerts are generated locally with the browser audio engine; no external sound files or internet connection are needed.
- Alerts are triggered on state changes, not every 2-second data refresh. First load is silent to avoid a false alert.


UPDATE: M30 + H4, AMD PHASE MARKERS, ESTIMATED ORDER FLOW
- Added M30 (30-minute) and H4 (4-hour) chart timeframes.
- Added chart annotations for candidate Consolidation, Manipulation and Distribution phases.
- Added estimated directional tick-volume delta, a 0-100 delta strength score and buyer/seller/neutral bias.
- Delta is NOT true bid/ask order flow: MT5 candle tick volume is weighted by candle close position. It cannot identify actual aggressive buyers/sellers, resting liquidity, or institutional orders.
- AMD phase labels are heuristic price-action candidates and can be wrong. Distribution is not proof of institutional distribution.
- Use demo mode and confirm any setup manually. The app is read-only and never places orders.
- After updating, recompile the MT5 bridge in MetaEditor and restart the Aurum server.


MARKET VOICE COMMENTARY
- A plain-language commentary panel now describes current price behaviour in a conversational style.
- It can describe sideways consolidation, a possible liquidity sweep / manipulation candidate, a range breakout, momentum displacement, or possible distribution after compression.
- Commentary updates with the selected timeframe's candle data.
- These descriptions are rule-based interpretations, not a human analyst, not proof of manipulation, and not trade instructions. Wait for candle closes and confirmation; a breakout or sweep can fail.


FAIR VALUE GAP (FVG) CHART MARKERS
- Added bullish FVG zones in translucent green and bearish FVG zones in translucent purple.
- Zones are detected with the common three-candle gap definition and the latest 10 detected zones are drawn forward to the right edge of the chart.
- FVGs are price-imbalance candidates, not guaranteed support/resistance and not proof of institutional orders. Zones may be revisited or invalidated.
