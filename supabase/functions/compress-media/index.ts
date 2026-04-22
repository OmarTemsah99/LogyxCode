import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.7.1';
import {
  ImageMagick,
  initializeImageMagick,
} from 'https://esm.sh/@imagemagick/magick-wasm@0.0.30';

// Fetch the WASM file explicitly to avoid "Invalid URL: magick.wasm" error in Edge Runtime
const wasmUrl = new URL(
  'https://esm.sh/@imagemagick/magick-wasm@0.0.30/dist/magick.wasm',
);
const wasmResponse = await fetch(wasmUrl);
const wasmBytes = new Uint8Array(await wasmResponse.arrayBuffer());

// Initialize ImageMagick with the fetched WASM bytes
await initializeImageMagick(wasmBytes);

const TARGET_BUCKET = 'ticket-attachment';
const MAX_WIDTH = 1200;

serve(async (req: Request) => {
  try {
    const { record } = await req.json();

    // 1. Validate bucket and context
    if (record?.bucket_id !== TARGET_BUCKET) {
      return new Response(JSON.stringify({ message: 'Not a target bucket' }), {
        status: 200,
      });
    }

    const name = record.name;
    const mimeType = record.metadata?.mimetype || '';

    if (!mimeType.startsWith('image/')) {
      return new Response(JSON.stringify({ message: 'Not an image' }), {
        status: 200,
      });
    }

    if (record.metadata?.compressed) {
      return new Response(JSON.stringify({ message: 'Already compressed' }), {
        status: 200,
      });
    }

    console.log(`Compressing ${name} using ImageMagick (WASM)...`);

    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    );

    // 2. Download original
    const { data: fileData, error: downloadError } = await supabaseAdmin.storage
      .from(TARGET_BUCKET)
      .download(name);

    if (downloadError || !fileData) {
      throw new Error(`Download failed: ${downloadError?.message}`);
    }

    const buffer = await fileData.arrayBuffer();
    const uint8Array = new Uint8Array(buffer);

    // 3. Process with ImageMagick
    const compressedData = await ImageMagick.read(uint8Array, (img) => {
      if (img.width > MAX_WIDTH) {
        img.resize(MAX_WIDTH, 0);
      }

      img.quality = 75;
      img.strip();

      return img.write((data) => data);
    });

    // 4. Upload back (overwrite)
    const { error: uploadError } = await supabaseAdmin.storage
      .from(TARGET_BUCKET)
      .upload(name, compressedData, {
        contentType: mimeType,
        upsert: true,
        metadata: { ...record.metadata, compressed: true },
      });

    if (uploadError) {
      throw new Error(`Upload failed: ${uploadError.message}`);
    }

    return new Response(JSON.stringify({ message: 'Success', name }), {
      status: 200,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error(message);
    return new Response(JSON.stringify({ error: message }), { status: 500 });
  }
});
