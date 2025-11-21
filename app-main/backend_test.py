import requests
import sys
import json
from datetime import datetime
import uuid

class EmergencyMedicalAPITester:
    def __init__(self, base_url="https://emergency-hub-61.preview.emergentagent.com/api"):
        self.base_url = base_url
        self.tests_run = 0
        self.tests_passed = 0
        self.test_user_id = f"test-user-{uuid.uuid4()}"

    def run_test(self, name, method, endpoint, expected_status, data=None, params=None):
        """Run a single API test"""
        url = f"{self.base_url}/{endpoint}"
        headers = {'Content-Type': 'application/json'}

        self.tests_run += 1
        print(f"\n🔍 Testing {name}...")
        print(f"   URL: {url}")
        if data:
            print(f"   Data: {json.dumps(data, indent=2)}")
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=headers, params=params, timeout=30)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=headers, timeout=30)

            print(f"   Response Status: {response.status_code}")
            
            success = response.status_code == expected_status
            if success:
                self.tests_passed += 1
                print(f"✅ Passed - Status: {response.status_code}")
                try:
                    response_data = response.json()
                    print(f"   Response: {json.dumps(response_data, indent=2)[:200]}...")
                    return True, response_data
                except:
                    return True, {}
            else:
                print(f"❌ Failed - Expected {expected_status}, got {response.status_code}")
                try:
                    error_data = response.json()
                    print(f"   Error: {json.dumps(error_data, indent=2)}")
                except:
                    print(f"   Error: {response.text}")
                return False, {}

        except Exception as e:
            print(f"❌ Failed - Error: {str(e)}")
            return False, {}

    def test_root_endpoint(self):
        """Test root API endpoint"""
        return self.run_test("Root API", "GET", "", 200)

    def test_user_preferences(self):
        """Test user preferences endpoints"""
        print("\n📋 Testing User Preferences...")
        
        # Get preferences (should create default)
        success1, prefs = self.run_test(
            "Get User Preferences (Create Default)",
            "GET",
            f"user/preferences/{self.test_user_id}",
            200
        )
        
        # Update preferences
        success2, updated_prefs = self.run_test(
            "Update User Preferences",
            "POST",
            f"user/preferences?userId={self.test_user_id}",
            200,
            data={"elderlyMode": True, "languagePreference": "hi"}
        )
        
        return success1 and success2

    def test_emergency_contact(self):
        """Test emergency contact endpoints"""
        print("\n👥 Testing Emergency Contact...")
        
        # Get contact (should return None initially)
        success1, contact = self.run_test(
            "Get Emergency Contact (Empty)",
            "GET",
            f"emergency-contact/{self.test_user_id}",
            200
        )
        
        # Save emergency contact
        success2, saved_contact = self.run_test(
            "Save Emergency Contact",
            "POST",
            "emergency-contact",
            200,
            data={
                "userId": self.test_user_id,
                "name": "Test Family Member",
                "phone": "+1-555-0123"
            }
        )
        
        # Get contact again (should return saved contact)
        success3, retrieved_contact = self.run_test(
            "Get Emergency Contact (Saved)",
            "GET",
            f"emergency-contact/{self.test_user_id}",
            200
        )
        
        return success1 and success2 and success3

    def test_alerts(self):
        """Test alerts endpoints"""
        print("\n🚨 Testing Alerts...")
        
        # Create alert
        success1, alert = self.run_test(
            "Create Alert",
            "POST",
            "alerts",
            200,
            data={
                "userId": self.test_user_id,
                "type": "emergency_call",
                "latitude": 28.6139,
                "longitude": 77.2090
            }
        )
        
        # Get alerts
        success2, alerts = self.run_test(
            "Get Alerts",
            "GET",
            f"alerts/{self.test_user_id}",
            200
        )
        
        return success1 and success2

    def test_ai_symptom_check(self):
        """Test AI symptom checker"""
        print("\n🤖 Testing AI Symptom Check...")
        
        success, analysis = self.run_test(
            "AI Symptom Check",
            "POST",
            "ai/symptom-check",
            200,
            data={
                "symptoms": "headache and fever for 2 days",
                "age": 30,
                "language": "en"
            }
        )
        
        if success and analysis:
            print(f"   AI Analysis Preview: {str(analysis.get('analysis', ''))[:100]}...")
        
        return success

    def test_ai_hospital_suggest(self):
        """Test AI hospital suggestion"""
        print("\n🏥 Testing AI Hospital Suggestion...")
        
        success, suggestion = self.run_test(
            "AI Hospital Suggestion",
            "POST",
            "ai/hospital-suggest",
            200,
            data={
                "symptoms": "chest pain and shortness of breath",
                "location": "New Delhi",
                "language": "en"
            }
        )
        
        if success and suggestion:
            print(f"   AI Suggestion Preview: {str(suggestion.get('suggestion', ''))[:100]}...")
        
        return success

    def test_nearby_hospitals(self):
        """Test nearby hospitals (mock data)"""
        print("\n🏥 Testing Nearby Hospitals (Mock Data)...")
        
        success, hospitals_data = self.run_test(
            "Get Nearby Hospitals",
            "POST",
            "hospitals/nearby",
            200,
            data={
                "latitude": 28.6139,
                "longitude": 77.2090
            }
        )
        
        if success and hospitals_data:
            hospitals = hospitals_data.get('hospitals', [])
            print(f"   Found {len(hospitals)} hospitals")
            if hospitals:
                print(f"   First hospital: {hospitals[0].get('name', 'Unknown')}")
        
        return success

def main():
    print("🚑 Emergency Medical Assistant API Testing")
    print("=" * 50)
    
    tester = EmergencyMedicalAPITester()
    
    # Run all tests
    tests = [
        ("Root Endpoint", tester.test_root_endpoint),
        ("User Preferences", tester.test_user_preferences),
        ("Emergency Contact", tester.test_emergency_contact),
        ("Alerts", tester.test_alerts),
        ("AI Symptom Check", tester.test_ai_symptom_check),
        ("AI Hospital Suggestion", tester.test_ai_hospital_suggest),
        ("Nearby Hospitals", tester.test_nearby_hospitals),
    ]
    
    for test_name, test_func in tests:
        try:
            test_func()
        except Exception as e:
            print(f"❌ {test_name} failed with exception: {str(e)}")
    
    # Print final results
    print("\n" + "=" * 50)
    print(f"📊 Final Results: {tester.tests_passed}/{tester.tests_run} tests passed")
    
    if tester.tests_passed == tester.tests_run:
        print("🎉 All tests passed!")
        return 0
    else:
        print(f"⚠️  {tester.tests_run - tester.tests_passed} tests failed")
        return 1

if __name__ == "__main__":
    sys.exit(main())