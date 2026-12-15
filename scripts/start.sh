#!/bin/zsh
# يشغّل خادم أوقية الكعك + نفق cloudflared، ويطلع رابط ربط للجوال.
cd "$(dirname "$0")/.."
TOKEN_FILE="$HOME/.uqiya-token"; [ -f "$TOKEN_FILE" ] || (openssl rand -hex 12 > "$TOKEN_FILE"; chmod 600 "$TOKEN_FILE")
export UQIYA_TOKEN="$(cat "$TOKEN_FILE")"
pkill -f "server/server.js" 2>/dev/null; pkill -f "cloudflared tunnel --url http://localhost:8787" 2>/dev/null
LOG="$HOME/Library/Logs/uqiya"; mkdir -p "$LOG"
/usr/local/bin/node server/server.js > "$LOG/server.log" 2>&1 &
URL=""
for t in {1..6}; do
  /opt/homebrew/bin/cloudflared tunnel --url http://localhost:8787 > "$LOG/tunnel.log" 2>&1 &
  CF=$!
  for i in {1..30}; do URL=$(grep -aoE "https://[a-z0-9-]+\.trycloudflare\.com" "$LOG/tunnel.log" | head -1); [ -n "$URL" ] && break; kill -0 $CF 2>/dev/null || break; sleep 1; done
  [ -n "$URL" ] && break; kill $CF 2>/dev/null; sleep $((t*20))  # Cloudflare يحد الطلبات؛ ننتظر ونعيد
done
PAIR="https://uqiya-cakes.vercel.app/#pair=$URL&t=$UQIYA_TOKEN"
echo "$PAIR" > "$LOG/pair-link.txt"; echo "$PAIR"
osascript -e "display notification \"رابط الربط في ~/Library/Logs/uqiya/pair-link.txt\" with title \"أوقية الكعك: المساعد شغّال\"" 2>/dev/null
wait
