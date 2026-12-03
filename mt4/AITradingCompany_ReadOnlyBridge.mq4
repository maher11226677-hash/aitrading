#property strict
#property version   "2.00"
#property description "AI Trading Company - read-only demo quote and candle bridge. No order functions."

input string EndpointURL = "https://YOUR-SITE-DOMAIN/api/mt4/quotes";
input string BridgeToken = "PASTE_SERVER_BRIDGE_TOKEN_HERE";
input string SymbolMap = "XAUUSD:XAUUSD,EURUSD:EURUSD,GBPUSD:GBPUSD,USDJPY:USDJPY,AUDUSD:AUDUSD,USDCAD:USDCAD,USDCHF:USDCHF";
input int SendEverySeconds = 5;
input int CandlesPerSeries = 100;
input int RequestTimeoutMs = 6000;

string AllowedCanonical[] = {"XAUUSD", "EURUSD", "GBPUSD", "USDJPY", "AUDUSD", "USDCAD", "USDCHF"};

string EscapeJson(const string value)
{
   string out = "";
   for(int i = 0; i < StringLen(value); i++)
   {
      ushort c = StringGetCharacter(value, i);
      if(c == 34) out += "\\\"";
      else if(c == 92) out += "\\\\";
      else if(c < 32) out += " ";
      else out += ShortToString(c);
   }
   return out;
}

bool IsCanonicalAllowed(const string symbol)
{
   for(int i = 0; i < ArraySize(AllowedCanonical); i++)
      if(symbol == AllowedCanonical[i]) return true;
   return false;
}

string BuildSeries(const string canonical, const string brokerSymbol, const int timeframe, const string timeframeName, const int requestedBars, const int digits)
{
   int available = iBars(brokerSymbol, timeframe) - 1; // Exclude shift 0, which is still forming.
   int count = MathMin(requestedBars, available);
   if(count < 1) return "";
   string bars = "";
   for(int shift = count; shift >= 1; shift--)
   {
      datetime barTime = iTime(brokerSymbol, timeframe, shift);
      double open = iOpen(brokerSymbol, timeframe, shift);
      double high = iHigh(brokerSymbol, timeframe, shift);
      double low = iLow(brokerSymbol, timeframe, shift);
      double close = iClose(brokerSymbol, timeframe, shift);
      if(barTime <= 0 || open <= 0 || high <= 0 || low <= 0 || close <= 0 || high < MathMax(open, close) || low > MathMin(open, close) || high < low)
         return ""; // Do not submit a partial or malformed candle series.
      if(StringLen(bars) > 0) bars += ",";
      bars += "{\"time\":" + IntegerToString((long)barTime) +
              ",\"open\":" + DoubleToString(open, digits) +
              ",\"high\":" + DoubleToString(high, digits) +
              ",\"low\":" + DoubleToString(low, digits) +
              ",\"close\":" + DoubleToString(close, digits) + "}";
   }
   return "{\"symbol\":\"" + canonical + "\",\"brokerSymbol\":\"" + EscapeJson(brokerSymbol) +
          "\",\"timeframe\":\"" + timeframeName + "\",\"bars\":[" + bars + "]}";
}

string BuildPayload()
{
   string parts[];
   int count = StringSplit(SymbolMap, ',', parts);
   if(count < 1 || count > ArraySize(AllowedCanonical)) return "";
   int requestedBars = CandlesPerSeries;
   if(requestedBars < 1) requestedBars = 1;
   if(requestedBars > 100) requestedBars = 100;

   string quoteItems = "";
   string candleItems = "";
   string used[];
   ArrayResize(used, 0);
   for(int i = 0; i < count; i++)
   {
      string mapping = parts[i];
      StringTrimLeft(mapping); StringTrimRight(mapping);
      int colon = StringFind(mapping, ":");
      if(colon <= 0 || colon >= StringLen(mapping) - 1) continue;
      string canonical = StringSubstr(mapping, 0, colon);
      string brokerSymbol = StringSubstr(mapping, colon + 1);
      StringTrimLeft(canonical); StringTrimRight(canonical);
      StringTrimLeft(brokerSymbol); StringTrimRight(brokerSymbol);
      if(!IsCanonicalAllowed(canonical) || StringLen(brokerSymbol) < 1 || StringLen(brokerSymbol) > 32) continue;
      bool duplicate = false;
      for(int j = 0; j < ArraySize(used); j++) if(used[j] == canonical) duplicate = true;
      if(duplicate || !SymbolSelect(brokerSymbol, true)) continue;
      double bid = MarketInfo(brokerSymbol, MODE_BID);
      double ask = MarketInfo(brokerSymbol, MODE_ASK);
      double point = MarketInfo(brokerSymbol, MODE_POINT);
      double tickPoints = MarketInfo(brokerSymbol, MODE_TICKSIZE);
      int digits = (int)MarketInfo(brokerSymbol, MODE_DIGITS);
      double tickSize = tickPoints > 0 ? tickPoints * point : point;
      if(bid <= 0 || ask < bid || digits < 0 || digits > 8 || point <= 0 || tickSize <= 0) continue;
      if(StringLen(quoteItems) > 0) quoteItems += ",";
      int tickDigits = digits + 3;
      if(tickDigits > 8) tickDigits = 8;
      quoteItems += "{\"symbol\":\"" + canonical + "\",\"brokerSymbol\":\"" + EscapeJson(brokerSymbol) +
                    "\",\"bid\":" + DoubleToString(bid, digits) +
                    ",\"ask\":" + DoubleToString(ask, digits) +
                    ",\"tickSize\":" + DoubleToString(tickSize, tickDigits) +
                    ",\"digits\":" + IntegerToString(digits) + "}";
      int n = ArraySize(used); ArrayResize(used, n + 1); used[n] = canonical;

      string m15 = BuildSeries(canonical, brokerSymbol, PERIOD_M15, "M15", requestedBars, digits);
      string h1 = BuildSeries(canonical, brokerSymbol, PERIOD_H1, "H1", requestedBars, digits);
      if(StringLen(m15) > 0) { if(StringLen(candleItems) > 0) candleItems += ","; candleItems += m15; }
      if(StringLen(h1) > 0) { if(StringLen(candleItems) > 0) candleItems += ","; candleItems += h1; }
   }
   if(StringLen(quoteItems) == 0) return "";
   // TimeCurrent and iTime both use the broker's MT4 server clock; keep this source timestamp separate from server receipt time.
   string payload = "{\"source\":\"MT4_DEMO\",\"sourceTime\":" + IntegerToString((long)TimeCurrent()) +
                    ",\"quotes\":[" + quoteItems + "],\"candles\":[" + candleItems + "]}";
   return payload;
}

void SendSnapshot()
{
   if(!IsDemo()) return;
   string payload = BuildPayload();
   if(StringLen(payload) == 0) { Print("Bridge: no valid demo market data available; no data sent."); return; }
   char request[];
   int bytes = StringToCharArray(payload, request, 0, WHOLE_ARRAY, CP_UTF8);
   if(bytes <= 1) return;
   ArrayResize(request, bytes - 1); // Remove StringToCharArray's NUL terminator.
   char response[];
   string responseHeaders;
   string headers = "Content-Type: application/json\r\nAuthorization: Bearer " + BridgeToken + "\r\n";
   int timeoutMs = RequestTimeoutMs;
   if(timeoutMs < 1000 || timeoutMs > 15000) timeoutMs = 6000;
   ResetLastError();
   int status = WebRequest("POST", EndpointURL, headers, timeoutMs, request, response, responseHeaders);
   if(status == -1) Print("Bridge: HTTPS request failed; check MT4 WebRequest allow-list and connection. Error=", GetLastError());
   else if(status < 200 || status >= 300) Print("Bridge: server rejected demo market batch. HTTP=", status, " Response=", CharArrayToString(response, 0, -1, CP_UTF8));
   else Print("Bridge: demo quote and candle batch accepted. HTTP=", status);
}

int OnInit()
{
   if(!IsDemo())
   {
      Alert("This read-only bridge runs on demo accounts only. It will not start on a real account.");
      return INIT_FAILED;
   }
   if(StringFind(EndpointURL, "https://") != 0 || StringFind(BridgeToken, "PASTE_") == 0 || StringLen(BridgeToken) < 32)
   {
      Alert("Set an HTTPS endpoint and a private bridge token of at least 32 characters in the EA inputs.");
      return INIT_PARAMETERS_INCORRECT;
   }
   int timerSeconds = SendEverySeconds;
   if(timerSeconds < 5) timerSeconds = 5;
   EventSetTimer(timerSeconds);
   SendSnapshot();
   Print("AI Trading Company read-only demo quote and candle bridge initialized. Trading is not implemented.");
   return INIT_SUCCEEDED;
}

void OnDeinit(const int reason)
{
   EventKillTimer();
}

void OnTimer()
{
   SendSnapshot();
}
