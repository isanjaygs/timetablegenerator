from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from models import TimetableRequest, TimetableResponse
from solver import generate_timetable

app = FastAPI(title="Timetable Allocation API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def read_root():
    return {"message": "Timetable Solver API is running"}

@app.post("/generate", response_model=TimetableResponse)
def generate(request: TimetableRequest):
    req_dict = request.model_dump()
    
    try:
        # Call the OR-Tools solver algorithm directly
        result = generate_timetable(req_dict)
        return TimetableResponse(**result)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
