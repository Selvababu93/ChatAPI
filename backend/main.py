from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from typing import List, Dict, Optional
import json
import logging
from datetime import datetime


# Configure logging
logging.basicConfig(
    level = logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[logging.StreamHandler()]
)

logger = logging.getLogger(__name__)



app = FastAPI(
    title="Chat API",
    description="Real-Time chat application backend using FastAPI WebSockets",
    version="1.0.0"
)

# Enable CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials = True,
    allow_methods = ["*"],
    allow_headers = ["*"],
)

# Store active connections
class ConnectionManager:
    def __init__(self):
        self.active_connections : List[WebSocket] = []
        self.user_connections : Dict[str, WebSocket] = {}
        self.online_users: List[str] = []
        self.message_history: List[Dict] = []   # store recent messages
        self.max_history = 50   # maximum messages to store

    async def connect(self, websocket: WebSocket, client_id: str):
        await websocket.accept()
        self.active_connections.append(websocket)
        self.user_connections[client_id] = websocket
        self.online_users.append(client_id)
        logger.info(f"Client connected: {client_id}")

        # Send message history to new user
        if self.message_history:
            await websocket.send_text(json.dumps({
                "type" : "history",
                "messages" : self.message_history
            }))

        await self.broadcast_online_users()

    def disconnect(self, websocket: WebSocket, client_id: str):
        self.active_connections.remove(websocket)
        if client_id in self.user_connections:
            del self.user_connections[client_id]
        if client_id in self.online_users:
            self.online_users.remove(client_id)
        logger.info(f"Client disconnected: {client_id}")

    async def broadcast_online_users(self):
        message = json.dumps({
            "type" : "users_list",
            "users" : self.online_users,
            "count" : len(self.online_users)
        })
        await self.broadcast(message)

    async def broadcast(self, message: str):
        # Parse message to potentially store in history
        try:
            msg_data = json.loads(message)
            # store regular messages in history
            if msg_data.get("type") == "message":
                # Add timestamp if not present
                if "timestamp" not in msg_data:
                    msg_data["timestamp"] = datetime.now().isoformat()

                # Add to history and trim if needed
                self.message_history.append(msg_data)
                if len(self.message_history) > self.max_history:
                    self.message_history = self.message_history[-self.max_history]
        except:
            pass # Not a JSON message or other error
        # Send to all connections
        disconnected = []
        for connection in self.active_connections:
            try:
                await connection.send_text(message)
            except Exception as e:
                logger.error(f"Error sending message: {e}")
                disconnected.append(connection)

manager = ConnectionManager()


@app.websocket("/ws/{client_id}")
async def websocket_endpoint(websocket: WebSocket, client_id: str):
    await manager.connect(websocket, client_id)
    try:
        while True:
            data = await websocket.receive_text()
            try:
                message = json.loads(data)
                message["sender"] = client_id
                message["timestamp"] = datetime.now().isoformat()   # Add server timestamp
                await manager.broadcast(json.dumps(message))
            except json.JSONDecodeError:
                logger.error(f"Invalid JSON received: {data}")
                await websocket.send_text(json.dumps({
                    "type" : "error",
                    "message" : "Invalid message format"
                }))

    except WebSocketDisconnect:
        manager.disconnect(websocket, client_id)
        await manager.broadcast(json.dumps({
            "type" : "system",
            "message" : f"User {client_id} left the chat",
            "timestamp" : datetime.now().isoformat()
        }))
        await manager.broadcast_online_users()
    except Exception as e:
        logger.error(f"Websocket error: {e}")
        manager.disconnect(websocket, client_id)

# Health check endpoint
@app.get("/health", tags=["health"])
async def health_check():
    return {
        "status" : "healthy",
        "connections" : len(manager.active_connections),
        "users" : len(manager.online_users)
    }


if __name__ == '__main__':
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)