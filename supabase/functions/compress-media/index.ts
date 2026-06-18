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

const TARGET_BUCKETS = [
  'ticket-attachment',
  'attachments',
  'editor-uploads',
  'avatars',
];
const MAX_WIDTH = 1200;

serve(async (req: Request) => {
  try {
    const { record } = await req.json();

    // 1. Validate bucket and context
    if (!TARGET_BUCKETS.includes(record?.bucket_id)) {
      return new Response(
        JSON.stringify({
          message: `Not a target bucket: ${record?.bucket_id}`,
        }),
        { status: 200 },
      );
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

    console.log(
      `Compressing ${name} in bucket ${record.bucket_id} using ImageMagick (WASM)...`,
    );

    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    );

    // 2. Download original
    const { data: fileData, error: downloadError } = await supabaseAdmin.storage
      .from(record.bucket_id)
      .download(name);

    if (downloadError || !fileData) {
      throw new Error(`Download failed: ${downloadError?.message}`);
    }

    const buffer = await fileData.arrayBuffer();
    const uint8Array = new Uint8Array(buffer);

    // 3. Process with ImageMagick
    const compressedData = ImageMagick.read(uint8Array, (img) => {
      if (img.width > MAX_WIDTH) {
        img.resize(MAX_WIDTH, 0);
      }

      img.quality = 75;
      img.strip();

      // Return a copy of the Uint8Array to prevent the underlying WASM memory from being cleared
      // when the ImageMagick.read callback completes and disposes of the image object.
      return img.write((data) => new Uint8Array(data));
    });

    // 4. Upload back (overwrite)
    const { error: uploadError } = await supabaseAdmin.storage
      .from(record.bucket_id)
      .upload(name, compressedData, {
        contentType: mimeType,
        upsert: true,
      });

    if (uploadError) {
      throw new Error(`Upload failed: ${uploadError.message}`);
    }

    // 5. Update the metadata directly in the storage.objects table to mark it as compressed
    const supabaseStorageAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      {
        db: {
          schema: 'storage',
        },
      },
    );

    const { error: updateDbError } = await supabaseStorageAdmin
      .from('objects')
      .update({
        metadata: { ...record.metadata, compressed: true },
      })
      .eq('id', record.id);

    if (updateDbError) {
      console.error(
        `Failed to update metadata in database: ${updateDbError.message}`,
      );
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
