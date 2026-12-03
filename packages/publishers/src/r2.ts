import fs from "node:fs";
import path from "node:path";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

function getR2Client(): { client: S3Client; bucket: string; publicBaseUrl: string } {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const bucket = process.env.R2_BUCKET_NAME?.trim();
  const publicBaseUrl = process.env.R2_PUBLIC_BASE_URL?.trim();

  if (!accountId || !accessKeyId || !secretAccessKey || !bucket || !publicBaseUrl) {
    throw new Error(
      "Cloudflare R2 ortam değişkenleri eksik (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, R2_PUBLIC_BASE_URL)."
    );
  }

  const client = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });

  return { client, bucket, publicBaseUrl: publicBaseUrl.replace(/\/+$/, "") };
}

export async function uploadFileToR2(params: {
  localPath: string;
  objectKey: string;
  contentType: string;
}): Promise<{ publicUrl: string; key: string }> {
  const { client, bucket, publicBaseUrl } = getR2Client();
  const body = fs.readFileSync(params.localPath);

  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: params.objectKey,
      Body: body,
      ContentType: params.contentType,
    })
  );

  return {
    key: params.objectKey,
    publicUrl: `${publicBaseUrl}/${params.objectKey}`,
  };
}

export function buildR2Key(projectId: string, filename: string): string {
  const safeName = path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, "_");
  return `exports/${projectId}/${Date.now()}_${safeName}`;
}
