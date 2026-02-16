from openai import OpenAI
import os
from dotenv import load_dotenv

load_dotenv()

client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))

def review_code(summary, static_output):

    prompt = f"""
You are a senior software engineer performing a professional code review.

Code Summary:
{summary}

Static Analysis Output:
{static_output}

Identify:
- Bugs
- Security issues
- Performance problems
- Code smells
- Best practice violations

Respond in clear bullet points.
"""

    response = client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[{"role": "user", "content": prompt}],
        temperature=0.2
    )

    return response.choices[0].message.content
