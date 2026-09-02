import joblib
import pandas as pd
import numpy as np

features = joblib.load('ml_prediction_dir/saved_models/volve_iso_features.joblib')
model = joblib.load('ml_prediction_dir/saved_models/volve_iso_forest.joblib')

df = pd.DataFrame(columns=features)
df.loc[0] = 0.0

print("Predict 0s:", model.predict(df))
print("Decision 0s:", model.decision_function(df))
