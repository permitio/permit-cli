# Save this as example.py, and start it with: uvicorn example:app
import os

from fastapi import FastAPI
from fastapi.responses import JSONResponse
from permit import Permit

app = FastAPI()

permit = Permit(
    pdp="http://localhost:7766",
    token=os.environ["PERMIT_API_KEY"],
)


@app.get("/")
async def check_permissions():
    # A check that fails raises an error, and the app answers 500.
    if await permit.check("{{USER_ID}}", "{{ACTIONS}}", "{{RESOURCES}}"):
        status = 200
        result = "{{USER_NAME}} is PERMITTED to {{ACTIONS}} {{RESOURCES}}!"
    else:
        status = 403
        result = "{{USER_NAME}} is NOT PERMITTED to {{ACTIONS}} {{RESOURCES}}!"
    return JSONResponse({"result": result}, status_code=status)
