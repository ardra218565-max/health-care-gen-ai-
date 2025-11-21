import { useState, useEffect, useRef } from "react";
import axios from "axios";
import { API } from "@/App";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import {
  Phone,
  MapPin,
  Mic,
  Settings,
  Heart,
  Hospital,
  AlertCircle,
  Loader2,
  User,
  Languages,
  Volume2,
  UserPlus,
  Activity
} from "lucide-react";

const Dashboard = () => {
  const [userId] = useState(() => {
    let id = localStorage.getItem('userId');
    if (!id) {
      id = `user-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      localStorage.setItem('userId', id);
    }
    return id;
  });

  const [elderlyMode, setElderlyMode] = useState(false);
  const [language, setLanguage] = useState('en');
  const [isListening, setIsListening] = useState(false);
  const [emergencyContact, setEmergencyContact] = useState(null);
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [symptoms, setSymptoms] = useState('');
  const [symptomAnalysis, setSymptomAnalysis] = useState(null);
  const [hospitalLocation, setHospitalLocation] = useState('');
  const [hospitalSuggestion, setHospitalSuggestion] = useState(null);
  const [nearbyHospitals, setNearbyHospitals] = useState([]);
  const [loading, setLoading] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [contactDialogOpen, setContactDialogOpen] = useState(false);
  const [symptomDialogOpen, setSymptomDialogOpen] = useState(false);
  const [hospitalDialogOpen, setHospitalDialogOpen] = useState(false);
  const [nearbyDialogOpen, setNearbyDialogOpen] = useState(false);
  
  const recognitionRef = useRef(null);

  useEffect(() => {
    loadUserData();
    initSpeechRecognition();
  }, []);

  const loadUserData = async () => {
    try {
      const [prefsRes, contactRes] = await Promise.all([
        axios.get(`${API}/user/preferences/${userId}`),
        axios.get(`${API}/emergency-contact/${userId}`)
      ]);
      
      if (prefsRes.data) {
        setElderlyMode(prefsRes.data.elderlyMode || false);
        setLanguage(prefsRes.data.languagePreference || 'en');
      }
      
      if (contactRes.data) {
        setEmergencyContact(contactRes.data);
        setContactName(contactRes.data.name);
        setContactPhone(contactRes.data.phone);
      }
    } catch (error) {
      console.error('Error loading user data:', error);
    }
  };

  const initSpeechRecognition = () => {
    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = false;
      recognitionRef.current.interimResults = false;
      recognitionRef.current.lang = language === 'en' ? 'en-US' : language === 'hi' ? 'hi-IN' : 'es-ES';

      recognitionRef.current.onresult = (event) => {
        const transcript = event.results[0][0].transcript.toLowerCase();
        processVoiceCommand(transcript);
        setIsListening(false);
      };

      recognitionRef.current.onerror = () => {
        setIsListening(false);
        toast.error('Voice recognition error. Please try again.');
      };

      recognitionRef.current.onend = () => {
        setIsListening(false);
      };
    }
  };

  const processVoiceCommand = (transcript) => {
    toast.info(`Voice command: ${transcript}`);
    
    if (transcript.includes('emergency') || transcript.includes('help') || transcript.includes('108')) {
      callEmergency();
    } else if (transcript.includes('contact') || transcript.includes('family')) {
      callEmergencyContact();
    } else if (transcript.includes('location') || transcript.includes('where')) {
      shareLocation();
    } else if (transcript.includes('hospital') || transcript.includes('nearby')) {
      findNearbyHospitals();
    } else {
      toast.info('Say: "emergency", "contact family", "share location", or "nearby hospitals"');
    }
  };

  const startListening = () => {
    if (recognitionRef.current) {
      setIsListening(true);
      recognitionRef.current.start();
      toast.info('Listening... Speak your command');
    } else {
      toast.error('Voice recognition not supported in this browser');
    }
  };

  const updatePreferences = async (newElderlyMode, newLanguage) => {
    try {
      await axios.post(`${API}/user/preferences?userId=${userId}`, {
        elderlyMode: newElderlyMode,
        languagePreference: newLanguage
      });
      setElderlyMode(newElderlyMode);
      setLanguage(newLanguage);
      toast.success('Preferences updated successfully');
      if (recognitionRef.current) {
        recognitionRef.current.lang = newLanguage === 'en' ? 'en-US' : newLanguage === 'hi' ? 'hi-IN' : 'es-ES';
      }
    } catch (error) {
      toast.error('Failed to update preferences');
    }
  };

  const saveEmergencyContact = async () => {
    if (!contactName || !contactPhone) {
      toast.error('Please fill in all fields');
      return;
    }
    
    try {
      const res = await axios.post(`${API}/emergency-contact`, {
        userId,
        name: contactName,
        phone: contactPhone
      });
      setEmergencyContact(res.data);
      toast.success('Emergency contact saved');
      setContactDialogOpen(false);
    } catch (error) {
      toast.error('Failed to save contact');
    }
  };

  const callEmergency = async () => {
    try {
      await axios.post(`${API}/alerts`, {
        userId,
        type: 'emergency_call'
      });
      window.open('tel:108', '_self');
      toast.success('Calling Emergency Services (108)');
    } catch (error) {
      window.open('tel:108', '_self');
    }
  };

  const callEmergencyContact = async () => {
    if (!emergencyContact) {
      toast.error('No emergency contact saved. Please add one in settings.');
      return;
    }
    
    try {
      await axios.post(`${API}/alerts`, {
        userId,
        type: 'contact_call'
      });
      window.open(`tel:${emergencyContact.phone}`, '_self');
      toast.success(`Calling ${emergencyContact.name}`);
    } catch (error) {
      window.open(`tel:${emergencyContact.phone}`, '_self');
    }
  };

  const shareLocation = async () => {
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const { latitude, longitude } = position.coords;
          try {
            await axios.post(`${API}/alerts`, {
              userId,
              type: 'location_share',
              latitude,
              longitude
            });
            const mapsUrl = `https://www.google.com/maps?q=${latitude},${longitude}`;
            navigator.clipboard.writeText(mapsUrl);
            toast.success('Location copied to clipboard! You can share it now.');
            window.open(mapsUrl, '_blank');
          } catch (error) {
            toast.error('Failed to save location alert');
          }
        },
        () => {
          toast.error('Unable to get your location. Please enable location services.');
        }
      );
    } else {
      toast.error('Geolocation not supported by your browser');
    }
  };

  const findNearbyHospitals = async () => {
    if ('geolocation' in navigator) {
      setLoading(true);
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const { latitude, longitude } = position.coords;
          try {
            const res = await axios.post(`${API}/hospitals/nearby`, {
              latitude,
              longitude
            });
            setNearbyHospitals(res.data.hospitals || []);
            setNearbyDialogOpen(true);
            toast.success('Found nearby hospitals');
          } catch (error) {
            toast.error('Failed to fetch nearby hospitals');
          } finally {
            setLoading(false);
          }
        },
        () => {
          setLoading(false);
          toast.error('Unable to get your location');
        }
      );
    } else {
      toast.error('Geolocation not supported');
    }
  };

  const checkSymptoms = async () => {
    if (!symptoms.trim()) {
      toast.error('Please describe your symptoms');
      return;
    }
    
    setLoading(true);
    try {
      const res = await axios.post(`${API}/ai/symptom-check`, {
        symptoms,
        language
      });
      setSymptomAnalysis(res.data.analysis);
      toast.success('Analysis complete');
    } catch (error) {
      toast.error('Failed to analyze symptoms');
    } finally {
      setLoading(false);
    }
  };

  const suggestHospital = async () => {
    if (!symptoms.trim() || !hospitalLocation.trim()) {
      toast.error('Please provide symptoms and location');
      return;
    }
    
    setLoading(true);
    try {
      const res = await axios.post(`${API}/ai/hospital-suggest`, {
        symptoms,
        location: hospitalLocation,
        language
      });
      setHospitalSuggestion(res.data.suggestion);
      toast.success('Suggestion ready');
    } catch (error) {
      toast.error('Failed to get hospital suggestion');
    } finally {
      setLoading(false);
    }
  };

  const buttonSize = elderlyMode ? 'lg' : 'default';
  const textSize = elderlyMode ? 'text-lg' : 'text-base';

  return (
    <div className="min-h-screen p-4 md:p-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-4xl md:text-5xl font-bold text-teal-700 mb-2" data-testid="app-title">
              Emergency Medical Assistant
            </h1>
            <p className="text-gray-600" data-testid="app-subtitle">Your health companion in emergencies</p>
          </div>
          <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size={buttonSize} data-testid="settings-button">
                <Settings className="mr-2 h-5 w-5" />
                Settings
              </Button>
            </DialogTrigger>
            <DialogContent data-testid="settings-dialog">
              <DialogHeader>
                <DialogTitle>Settings</DialogTitle>
                <DialogDescription>Customize your experience</DialogDescription>
              </DialogHeader>
              <div className="space-y-6 py-4">
                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <Label htmlFor="elderly-mode">Elderly Mode</Label>
                    <p className="text-sm text-gray-500">Larger buttons and text</p>
                  </div>
                  <Switch
                    id="elderly-mode"
                    checked={elderlyMode}
                    onCheckedChange={(checked) => updatePreferences(checked, language)}
                    data-testid="elderly-mode-switch"
                  />
                </div>
                <Separator />
                <div className="space-y-2">
                  <Label htmlFor="language">Language</Label>
                  <select
                    id="language"
                    value={language}
                    onChange={(e) => updatePreferences(elderlyMode, e.target.value)}
                    className="w-full p-2 border rounded-md"
                    data-testid="language-select"
                  >
                    <option value="en">English</option>
                    <option value="hi">Hindi (हिंदी)</option>
                    <option value="es">Spanish (Español)</option>
                  </select>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        {/* Voice Command Button */}
        <div className="mb-8 flex justify-center">
          <Button
            onClick={startListening}
            disabled={isListening}
            size={elderlyMode ? 'lg' : 'default'}
            className="bg-gradient-to-r from-teal-500 to-cyan-500 hover:from-teal-600 hover:to-cyan-600 text-white shadow-lg px-8 py-6 text-lg rounded-full"
            data-testid="voice-command-button"
          >
            {isListening ? (
              <>
                <Volume2 className="mr-2 h-6 w-6 animate-pulse" />
                Listening...
              </>
            ) : (
              <>
                <Mic className="mr-2 h-6 w-6" />
                Voice Command
              </>
            )}
          </Button>
        </div>

        {/* Emergency Actions */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <Card className="bg-gradient-to-br from-red-50 to-red-100 border-red-200 hover:shadow-lg transition-all" data-testid="emergency-card">
            <CardContent className="p-6">
              <Button
                onClick={callEmergency}
                size={buttonSize}
                className="w-full bg-red-500 hover:bg-red-600 text-white font-semibold shadow-md"
                data-testid="call-108-button"
              >
                <Phone className="mr-2 h-5 w-5" />
                <span className={textSize}>Call 108</span>
              </Button>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-blue-50 to-blue-100 border-blue-200 hover:shadow-lg transition-all" data-testid="contact-card">
            <CardContent className="p-6">
              <Button
                onClick={callEmergencyContact}
                size={buttonSize}
                className="w-full bg-blue-500 hover:bg-blue-600 text-white font-semibold shadow-md"
                data-testid="call-contact-button"
              >
                <UserPlus className="mr-2 h-5 w-5" />
                <span className={textSize}>Call Contact</span>
              </Button>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-green-50 to-green-100 border-green-200 hover:shadow-lg transition-all" data-testid="location-card">
            <CardContent className="p-6">
              <Button
                onClick={shareLocation}
                size={buttonSize}
                className="w-full bg-green-500 hover:bg-green-600 text-white font-semibold shadow-md"
                data-testid="share-location-button"
              >
                <MapPin className="mr-2 h-5 w-5" />
                <span className={textSize}>Share Location</span>
              </Button>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-purple-50 to-purple-100 border-purple-200 hover:shadow-lg transition-all" data-testid="hospitals-card">
            <CardContent className="p-6">
              <Button
                onClick={findNearbyHospitals}
                disabled={loading}
                size={buttonSize}
                className="w-full bg-purple-500 hover:bg-purple-600 text-white font-semibold shadow-md"
                data-testid="nearby-hospitals-button"
              >
                {loading ? (
                  <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                ) : (
                  <Hospital className="mr-2 h-5 w-5" />
                )}
                <span className={textSize}>Nearby Hospitals</span>
              </Button>
            </CardContent>
          </Card>
        </div>

        {/* AI Features & Contact Setup */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
          {/* Emergency Contact Setup */}
          <Card className="bg-white shadow-md" data-testid="contact-setup-card">
            <CardHeader>
              <CardTitle className="flex items-center text-teal-700">
                <User className="mr-2 h-5 w-5" />
                Emergency Contact
              </CardTitle>
              <CardDescription>Save a family member's contact</CardDescription>
            </CardHeader>
            <CardContent>
              {emergencyContact ? (
                <div className="space-y-2" data-testid="contact-info">
                  <p className="font-medium">{emergencyContact.name}</p>
                  <p className="text-gray-600">{emergencyContact.phone}</p>
                  <Button
                    onClick={() => setContactDialogOpen(true)}
                    variant="outline"
                    size="sm"
                    className="w-full"
                    data-testid="edit-contact-button"
                  >
                    Edit Contact
                  </Button>
                </div>
              ) : (
                <Dialog open={contactDialogOpen} onOpenChange={setContactDialogOpen}>
                  <DialogTrigger asChild>
                    <Button className="w-full" data-testid="add-contact-button">
                      <UserPlus className="mr-2 h-4 w-4" />
                      Add Contact
                    </Button>
                  </DialogTrigger>
                  <DialogContent data-testid="contact-dialog">
                    <DialogHeader>
                      <DialogTitle>Emergency Contact</DialogTitle>
                      <DialogDescription>Save a trusted person's contact</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                      <div className="space-y-2">
                        <Label htmlFor="contact-name">Name</Label>
                        <Input
                          id="contact-name"
                          value={contactName}
                          onChange={(e) => setContactName(e.target.value)}
                          placeholder="Enter name"
                          data-testid="contact-name-input"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="contact-phone">Phone Number</Label>
                        <Input
                          id="contact-phone"
                          value={contactPhone}
                          onChange={(e) => setContactPhone(e.target.value)}
                          placeholder="Enter phone number"
                          data-testid="contact-phone-input"
                        />
                      </div>
                      <Button onClick={saveEmergencyContact} className="w-full" data-testid="save-contact-button">
                        Save Contact
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>
              )}
            </CardContent>
          </Card>

          {/* Symptom Checker */}
          <Card className="bg-white shadow-md" data-testid="symptom-checker-card">
            <CardHeader>
              <CardTitle className="flex items-center text-orange-600">
                <Activity className="mr-2 h-5 w-5" />
                Symptom Checker
              </CardTitle>
              <CardDescription>AI-powered symptom analysis</CardDescription>
            </CardHeader>
            <CardContent>
              <Dialog open={symptomDialogOpen} onOpenChange={setSymptomDialogOpen}>
                <DialogTrigger asChild>
                  <Button className="w-full bg-orange-500 hover:bg-orange-600" data-testid="check-symptoms-button">
                    <Heart className="mr-2 h-4 w-4" />
                    Check Symptoms
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-2xl" data-testid="symptom-dialog">
                  <DialogHeader>
                    <DialogTitle>AI Symptom Checker</DialogTitle>
                    <DialogDescription>Describe your symptoms for AI analysis</DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 py-4">
                    <div className="space-y-2">
                      <Label htmlFor="symptoms">Symptoms</Label>
                      <Textarea
                        id="symptoms"
                        value={symptoms}
                        onChange={(e) => setSymptoms(e.target.value)}
                        placeholder="Describe your symptoms in detail..."
                        rows={4}
                        data-testid="symptoms-textarea"
                      />
                    </div>
                    <Button
                      onClick={checkSymptoms}
                      disabled={loading}
                      className="w-full"
                      data-testid="analyze-symptoms-button"
                    >
                      {loading ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Analyzing...
                        </>
                      ) : (
                        'Analyze Symptoms'
                      )}
                    </Button>
                    {symptomAnalysis && (
                      <div className="mt-4 p-4 bg-orange-50 rounded-lg border border-orange-200" data-testid="symptom-analysis-result">
                        <h4 className="font-semibold mb-2 text-orange-700">Analysis Result:</h4>
                        <div className="text-sm whitespace-pre-wrap text-gray-700">{symptomAnalysis}</div>
                      </div>
                    )}
                  </div>
                </DialogContent>
              </Dialog>
            </CardContent>
          </Card>

          {/* Hospital Suggestion */}
          <Card className="bg-white shadow-md" data-testid="hospital-suggestion-card">
            <CardHeader>
              <CardTitle className="flex items-center text-cyan-600">
                <Hospital className="mr-2 h-5 w-5" />
                Hospital Suggestion
              </CardTitle>
              <CardDescription>Get AI-powered recommendations</CardDescription>
            </CardHeader>
            <CardContent>
              <Dialog open={hospitalDialogOpen} onOpenChange={setHospitalDialogOpen}>
                <DialogTrigger asChild>
                  <Button className="w-full bg-cyan-500 hover:bg-cyan-600" data-testid="get-suggestion-button">
                    <AlertCircle className="mr-2 h-4 w-4" />
                    Get Suggestion
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-2xl" data-testid="hospital-suggestion-dialog">
                  <DialogHeader>
                    <DialogTitle>Hospital Recommendation</DialogTitle>
                    <DialogDescription>AI will suggest the best department</DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 py-4">
                    <div className="space-y-2">
                      <Label htmlFor="hospital-symptoms">Symptoms</Label>
                      <Textarea
                        id="hospital-symptoms"
                        value={symptoms}
                        onChange={(e) => setSymptoms(e.target.value)}
                        placeholder="Describe your symptoms..."
                        rows={3}
                        data-testid="hospital-symptoms-textarea"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="location">Your Location</Label>
                      <Input
                        id="location"
                        value={hospitalLocation}
                        onChange={(e) => setHospitalLocation(e.target.value)}
                        placeholder="Enter your city/area"
                        data-testid="hospital-location-input"
                      />
                    </div>
                    <Button
                      onClick={suggestHospital}
                      disabled={loading}
                      className="w-full"
                      data-testid="get-hospital-suggestion-button"
                    >
                      {loading ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Getting Suggestion...
                        </>
                      ) : (
                        'Get Recommendation'
                      )}
                    </Button>
                    {hospitalSuggestion && (
                      <div className="mt-4 p-4 bg-cyan-50 rounded-lg border border-cyan-200" data-testid="hospital-suggestion-result">
                        <h4 className="font-semibold mb-2 text-cyan-700">Recommendation:</h4>
                        <div className="text-sm whitespace-pre-wrap text-gray-700">{hospitalSuggestion}</div>
                      </div>
                    )}
                  </div>
                </DialogContent>
              </Dialog>
            </CardContent>
          </Card>
        </div>

        {/* Nearby Hospitals Dialog */}
        <Dialog open={nearbyDialogOpen} onOpenChange={setNearbyDialogOpen}>
          <DialogContent className="max-w-3xl" data-testid="nearby-hospitals-dialog">
            <DialogHeader>
              <DialogTitle>Nearby Hospitals</DialogTitle>
              <DialogDescription>Hospitals near your current location</DialogDescription>
            </DialogHeader>
            <ScrollArea className="h-[400px] pr-4">
              <div className="space-y-4" data-testid="hospitals-list">
                {nearbyHospitals.map((hospital) => (
                  <Card key={hospital.id} className="hover:shadow-md transition-shadow" data-testid={`hospital-${hospital.id}`}>
                    <CardContent className="p-4">
                      <div className="flex justify-between items-start">
                        <div className="space-y-1">
                          <h3 className="font-semibold text-lg text-teal-700">{hospital.name}</h3>
                          <p className="text-sm text-gray-600">{hospital.type}</p>
                          <p className="text-sm text-gray-500">{hospital.address}</p>
                          <p className="text-sm font-medium text-blue-600">{hospital.distance} away</p>
                        </div>
                        <div className="text-right space-y-2">
                          <div className="text-yellow-500 font-medium">★ {hospital.rating}</div>
                          <Button
                            size="sm"
                            onClick={() => window.open(`tel:${hospital.phone}`, '_self')}
                            data-testid={`call-hospital-${hospital.id}`}
                          >
                            <Phone className="mr-1 h-3 w-3" />
                            Call
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </ScrollArea>
          </DialogContent>
        </Dialog>

        {/* Footer */}
        <div className="mt-8 text-center text-sm text-gray-500">
          <p>In case of severe emergency, always call 108 immediately</p>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;