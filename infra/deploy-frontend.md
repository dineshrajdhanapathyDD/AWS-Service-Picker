# Deploying the frontend

The frontend is a static site (HTML/CSS/JS, no build step). You can host it on
Amazon S3 (optionally behind CloudFront) or any static host.

## 1. Set the API URL

After `sam deploy`, copy the `ApiUrl` output into `frontend/config.js`:

```js
window.APP_CONFIG = {
  API_BASE: 'https://YOUR_API_ID.execute-api.us-east-1.amazonaws.com',
  // ...
};
```

## 2. Create an S3 bucket for static hosting

```bash
aws s3 mb s3://your-service-picker-site --region us-east-1

# Enable static website hosting
aws s3 website s3://your-service-picker-site --index-document index.html
```

## 3. Upload the frontend

```bash
aws s3 sync ../frontend s3://your-service-picker-site --delete
```

## 4. (Recommended) Put CloudFront in front of it

Create a CloudFront distribution with the S3 bucket as origin for HTTPS and a
global CDN. Then set `ALLOWED_ORIGIN` in the SAM deploy to your CloudFront
domain and re-deploy so CORS is locked down:

```bash
sam deploy --parameter-overrides AllowedOrigin=https://YOUR_CF_DOMAIN
```

## Notes

- No AWS credentials live in the frontend. It only calls your API Gateway URL.
- For the showcase you can also just run everything locally with the dev server
  (`cd backend && npm start`) which serves the frontend and the API together.
