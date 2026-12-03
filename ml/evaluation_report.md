# FitnessTrek Food Recognition Evaluation Report

- **Status:** Pending live hosted model endpoint (`FOOD_RECOGNITION_ENDPOINT`) and 10+ user-supplied test meal photos.
- **Model Architecture & Training Pipeline:** EfficientNet-B0 transfer learning in [train_food_classifier.ipynb](./train_food_classifier.ipynb) (Food-101 base + consented `scan_logs` fine-tuning).
- **Evaluation Harness:** [evaluate_model.py](./evaluate_model.py) computes Top-1 accuracy, Top-3 accuracy, confusion matrix counts, and high-confidence failure examples from labeled meal photos without synthetic/placeholder accuracy numbers.

## How to Generate Measured Metrics on 10+ Test Meals

1. Create a test manifest CSV (`ml/test_meals/manifest.csv`) with columns:
   ```csv
   image_path,true_label
   meal01.jpg,pizza
   meal02.jpg,sushi
   ```
2. Run the evaluation harness against your hosted `FOOD_RECOGNITION_ENDPOINT`:
   ```bash
   data/.venv/Scripts/python.exe ml/evaluate_model.py --manifest ml/test_meals/manifest.csv --endpoint "$FOOD_RECOGNITION_ENDPOINT" --api-key "$FOOD_RECOGNITION_API_KEY"
   ```
3. The script overwrites this report with the measured metrics:
   - **Top-1 Accuracy** (`top1_correct / total`)
   - **Top-3 Accuracy** (`top3_correct / total`)
   - **Confusion Matrix** (`rows = true_label`, `cols = predicted_top1`)
   - **Failure Examples** (`sample_id`, `true_label`, `predicted_top1`, `confidence`, `top3`)
