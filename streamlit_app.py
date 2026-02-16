import streamlit as st
import requests
import os
from dotenv import load_dotenv

load_dotenv()

API_URL = os.getenv("BACKEND_URL", "http://127.0.0.1:8000")

def main():
    st.set_page_config(page_title="Code Review Agent", layout="wide")
    
    st.title("🧠 Code Review Agent")
    st.write("Paste your Python code below for static analysis and AI-powered review.")

    # Two-column layout
    col1, col2 = st.columns([1, 1])

    with col1:
        st.subheader("📝 Input Code")
        code = st.text_area("Python Code", height=600, placeholder="def example():\n    pass")
        
        if st.button("Analyze Code", type="primary"):
            if not code.strip():
                st.error("Please enter some code to analyze.")
            else:
                with st.spinner("Reviewing code..."):
                    try:
                        response = requests.post(f"{API_URL}/review", json={"code": code})
                        if response.status_code == 200:
                            result = response.json()
                            st.session_state.result = result
                            st.success("Review complete!")
                        else:
                            st.error(f"Error: {response.status_code} - {response.text}")
                    except requests.exceptions.ConnectionError:
                        st.error("Could not connect to backend. Is it running?")

    with col2:
        st.subheader("📊 Review Results")
        
        if "result" in st.session_state:
            result = st.session_state.result
            
            # Summary
            with st.expander("Code Summary", expanded=True):
                st.json(result.get("summary", {}))
            
            # Static Analysis
            with st.expander("Static Analysis (Pylint)", expanded=True):
                st.code(result.get("static_analysis", "No issues found."), language="text")
            
            # AI Review
            st.subheader("🤖 AI Feedback")
            st.markdown(result.get("ai_review", "No feedback available."))

if __name__ == "__main__":
    main()
