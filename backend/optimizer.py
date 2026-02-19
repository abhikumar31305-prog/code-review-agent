def optimize_feedback(issues):

    return [
        {
            "severity": "High" if "error" in i.lower() else "Medium",
            "issue": i
        }
        for i in set(issues)
    ]
