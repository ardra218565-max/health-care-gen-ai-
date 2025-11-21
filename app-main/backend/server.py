from fastapi import FastAPI, APIRouter, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict
from typing import List, Optional
import uuid
from datetime import datetime, timezone
from emergentintegrations.llm.chat import LlmChat, UserMessage

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Define Models
class UserPreferences(BaseModel):
    model_config = ConfigDict(extra="ignore")
    userId: str = Field(default_factory=lambda: str(uuid.uuid4()))
    languagePreference: str = "en"
    elderlyMode: bool = False
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class UserPreferencesUpdate(BaseModel):
    languagePreference: Optional[str] = None
    elderlyMode: Optional[bool] = None

class EmergencyContact(BaseModel):
    model_config = ConfigDict(extra="ignore")
    userId: str
    name: str
    phone: str
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class EmergencyContactCreate(BaseModel):
    userId: str
    name: str
    phone: str

class Alert(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    userId: str
    type: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class AlertCreate(BaseModel):
    userId: str
    type: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None

class SymptomCheckRequest(BaseModel):
    symptoms: str
    age: Optional[int] = None
    language: str = "en"

class HospitalSuggestionRequest(BaseModel):
    symptoms: str
    location: str
    language: str = "en"

class NearbyHospitalsRequest(BaseModel):
    latitude: float
    longitude: float

# Routes
@api_router.get("/")
async def root():
    return {"message": "Emergency Medical Assistant API"}

# User Preferences
@api_router.get("/user/preferences/{userId}", response_model=UserPreferences)
async def get_user_preferences(userId: str):
    prefs = await db.user_preferences.find_one({"userId": userId}, {"_id": 0})
    if not prefs:
        # Create default preferences
        new_prefs = UserPreferences(userId=userId)
        doc = new_prefs.model_dump()
        doc['timestamp'] = doc['timestamp'].isoformat()
        await db.user_preferences.insert_one(doc)
        return new_prefs
    if isinstance(prefs['timestamp'], str):
        prefs['timestamp'] = datetime.fromisoformat(prefs['timestamp'])
    return prefs

@api_router.post("/user/preferences", response_model=UserPreferences)
async def update_user_preferences(userId: str, update: UserPreferencesUpdate):
    existing = await db.user_preferences.find_one({"userId": userId})
    
    if existing:
        update_data = {k: v for k, v in update.model_dump().items() if v is not None}
        update_data['timestamp'] = datetime.now(timezone.utc).isoformat()
        await db.user_preferences.update_one(
            {"userId": userId},
            {"$set": update_data}
        )
    else:
        prefs = UserPreferences(userId=userId)
        if update.languagePreference:
            prefs.languagePreference = update.languagePreference
        if update.elderlyMode is not None:
            prefs.elderlyMode = update.elderlyMode
        doc = prefs.model_dump()
        doc['timestamp'] = doc['timestamp'].isoformat()
        await db.user_preferences.insert_one(doc)
    
    result = await db.user_preferences.find_one({"userId": userId}, {"_id": 0})
    if isinstance(result['timestamp'], str):
        result['timestamp'] = datetime.fromisoformat(result['timestamp'])
    return result

# Emergency Contact
@api_router.get("/emergency-contact/{userId}", response_model=Optional[EmergencyContact])
async def get_emergency_contact(userId: str):
    contact = await db.emergency_contacts.find_one({"userId": userId}, {"_id": 0})
    if not contact:
        return None
    if isinstance(contact['timestamp'], str):
        contact['timestamp'] = datetime.fromisoformat(contact['timestamp'])
    return contact

@api_router.post("/emergency-contact", response_model=EmergencyContact)
async def save_emergency_contact(contact_data: EmergencyContactCreate):
    contact = EmergencyContact(**contact_data.model_dump())
    doc = contact.model_dump()
    doc['timestamp'] = doc['timestamp'].isoformat()
    
    await db.emergency_contacts.update_one(
        {"userId": contact_data.userId},
        {"$set": doc},
        upsert=True
    )
    return contact

# Alerts
@api_router.get("/alerts/{userId}", response_model=List[Alert])
async def get_alerts(userId: str, limit: int = 50):
    alerts = await db.alerts.find({"userId": userId}, {"_id": 0}).sort("timestamp", -1).limit(limit).to_list(limit)
    for alert in alerts:
        if isinstance(alert['timestamp'], str):
            alert['timestamp'] = datetime.fromisoformat(alert['timestamp'])
    return alerts

@api_router.post("/alerts", response_model=Alert)
async def create_alert(alert_data: AlertCreate):
    alert = Alert(**alert_data.model_dump())
    doc = alert.model_dump()
    doc['timestamp'] = doc['timestamp'].isoformat()
    await db.alerts.insert_one(doc)
    return alert

# AI Features
@api_router.post("/ai/symptom-check")
async def symptom_check(request: SymptomCheckRequest):
    try:
        llm_key = os.environ.get('EMERGENT_LLM_KEY')
        if not llm_key:
            raise HTTPException(status_code=500, detail="LLM key not configured")
        
        system_message = "You are a medical AI assistant. Provide helpful, empathetic symptom analysis. Always recommend consulting a healthcare professional for serious concerns."
        
        chat = LlmChat(
            api_key=llm_key,
            session_id=f"symptom-check-{uuid.uuid4()}",
            system_message=system_message
        ).with_model("openai", "gpt-4o")
        
        age_info = f" Age: {request.age} years." if request.age else ""
        user_message = UserMessage(
            text=f"Analyze these symptoms:{age_info} Symptoms: {request.symptoms}. Provide: 1) Possible causes (3-4 brief points), 2) Severity level (mild/moderate/serious), 3) Recommendations. Keep it concise and clear."
        )
        
        response = await chat.send_message(user_message)
        return {"analysis": response, "symptoms": request.symptoms}
    except Exception as e:
        logging.error(f"Symptom check error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"AI service error: {str(e)}")

@api_router.post("/ai/hospital-suggest")
async def hospital_suggest(request: HospitalSuggestionRequest):
    try:
        llm_key = os.environ.get('EMERGENT_LLM_KEY')
        if not llm_key:
            raise HTTPException(status_code=500, detail="LLM key not configured")
        
        system_message = "You are a medical AI assistant helping users find appropriate hospital departments based on their symptoms."
        
        chat = LlmChat(
            api_key=llm_key,
            session_id=f"hospital-suggest-{uuid.uuid4()}",
            system_message=system_message
        ).with_model("openai", "gpt-4o")
        
        user_message = UserMessage(
            text=f"Based on symptoms: '{request.symptoms}' and location: '{request.location}', suggest: 1) What type of hospital department/specialist to visit (e.g., Emergency, Cardiology, ENT), 2) Urgency level, 3) What to prepare before going. Be concise."
        )
        
        response = await chat.send_message(user_message)
        return {"suggestion": response, "location": request.location}
    except Exception as e:
        logging.error(f"Hospital suggestion error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"AI service error: {str(e)}")

@api_router.post("/hospitals/nearby")
async def get_nearby_hospitals(request: NearbyHospitalsRequest):
    # Mock data for nearby hospitals
    # In production, integrate with Google Maps API or similar
    mock_hospitals = [
        {
            "id": "1",
            "name": "City General Hospital",
            "address": "123 Main Street",
            "distance": "0.8 km",
            "phone": "+1-555-0101",
            "type": "General Hospital",
            "rating": 4.5
        },
        {
            "id": "2",
            "name": "Emergency Care Center",
            "address": "456 Oak Avenue",
            "distance": "1.2 km",
            "phone": "+1-555-0102",
            "type": "Emergency Care",
            "rating": 4.7
        },
        {
            "id": "3",
            "name": "St. Mary's Medical Center",
            "address": "789 Pine Road",
            "distance": "2.5 km",
            "phone": "+1-555-0103",
            "type": "Medical Center",
            "rating": 4.3
        },
        {
            "id": "4",
            "name": "Community Health Clinic",
            "address": "321 Elm Street",
            "distance": "3.1 km",
            "phone": "+1-555-0104",
            "type": "Clinic",
            "rating": 4.0
        }
    ]
    
    return {"hospitals": mock_hospitals, "latitude": request.latitude, "longitude": request.longitude}

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()