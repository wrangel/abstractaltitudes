// src/backend/management/uploader/handlePano.mjs

import fs from "fs/promises";
import path from "path";
import readline from "readline";
import AdmZip from "adm-zip";
import sharp from "sharp";
import logger from "../../backend/utils/logger.mjs";
import vm from "vm";
import {
  THUMBNAIL_WIDTH,
  THUMBNAIL_HEIGHT,
  THUMBNAIL_QUALITY,
  THUMBNAIL_FILENAME,
  MODIFIED_FOLDER,
  ORIGINAL_FOLDER,
  S3_FOLDER,
} from "../../backend/constants.mjs";

/**
 * Parse levels and initialViewParameters from data.js content by evaluating it.
 */
function parseDataJs(dataJsContent) {
  try {
    const script = new vm.Script(dataJsContent + "\nAPP_DATA;");
    const context = vm.createContext({});
    const APP_DATA = script.runInContext(context);

    if (
      APP_DATA &&
      APP_DATA.scenes &&
      APP_DATA.scenes.length > 0 &&
      APP_DATA.scenes[0]
    ) {
      const scene = APP_DATA.scenes[0];
      return {
        levels: scene.levels || null,
        initialViewParameters: scene.initialViewParameters || null,
      };
    }

    return null;
  } catch (err) {
    console.warn(`Failed to parse data.js using vm: ${err}`);
    return null;
  }
}

/**
 * Rename panorama JPG, PTS, and ZIP files to folderName inside modified folder.
 */
async function renamePanoFiles(modifiedPath, folderName) {
  const files = await fs.readdir(modifiedPath);

  // Find and rename Panorama JPG (PANO_0001 or DJI_0001 etc.)
  const jpgFile = files.find(
    (f) => f.toLowerCase().includes("panorama") && /\.(jpe?g)$/i.test(f),
  );
  if (jpgFile) {
    const src = path.join(modifiedPath, jpgFile);
    const dest = path.join(modifiedPath, `${folderName}.jpg`);
    await fs.rename(src, dest);
    logger.info(`[${folderName}]: Renamed ${jpgFile} → ${folderName}.jpg`);
  }

  // Find and rename Panorama PTS
  const ptsFile = files.find(
    (f) =>
      f.toLowerCase().includes("panorama") && f.toLowerCase().endsWith(".pts"),
  );
  if (ptsFile) {
    const src = path.join(modifiedPath, ptsFile);
    const dest = path.join(modifiedPath, `${folderName}.pts`);
    await fs.rename(src, dest);
    logger.info(`[${folderName}]: Renamed ${ptsFile} → ${folderName}.pts`);
  }

  // Rename project-title.zip if exists
  if (files.includes("project-title.zip")) {
    const src = path.join(modifiedPath, "project-title.zip");
    const dest = path.join(modifiedPath, `${folderName}.zip`);
    await fs.rename(src, dest);
    logger.info(
      `[${folderName}]: Renamed project-title.zip → ${folderName}.zip`,
    );
  }
}

/**
 * Manage panorama folder: move files, extract ZIP, create thumbnail, parse metadata.
 * @param {string} mediaFolderPath
 * @param {string} folderName
 * @returns {Promise<{levels: any, initialViewParameters: any} | null>}
 */
export async function handlePano(mediaFolderPath, folderName) {
  const modifiedPath = path.join(mediaFolderPath, MODIFIED_FOLDER);
  const originalPath = path.join(mediaFolderPath, ORIGINAL_FOLDER);
  const s3Folder = path.join(modifiedPath, S3_FOLDER);

  logger.info(`[${folderName}]: Starting pano processing`);

  // --- INTERACTIVE PREFLIGHT CHECK ---
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const answer = await new Promise((resolve) => {
    rl.question(
      `[${folderName}]: Can you confirm that the following components are present?\n` +
        "  - 32 JPG files\n" +
        "  - PANO_0001 Panorama.jpg (or similar)\n" +
        "  - project-title.zip\n" +
        "Type 'Y' to proceed, 'N' to exit: ",
      (input) => {
        rl.close();
        resolve(input.trim().toLowerCase());
      },
    );
  });

  if (answer !== "y") {
    logger.error(
      `[${folderName}]: User did not confirm required files. Exiting.`,
    );
    process.exit(1);
  }

  // Ensure folders exist
  await fs.mkdir(modifiedPath, { recursive: true });
  await fs.mkdir(originalPath, { recursive: true });

  const rootFiles = await fs.readdir(mediaFolderPath);

  // Process files: split originals and previews
  const panoRegex = /^(.+?)_(\d{4})( Panorama)?\.[^.]+$/i;
  for (const file of rootFiles) {
    const match = file.match(panoRegex);
    if (!match) continue;

    const [, base, index, panoramaSuffix] = match;
    const src = path.join(mediaFolderPath, file);

    if (panoramaSuffix) {
      const dest = path.join(modifiedPath, file);
      await fs.rename(src, dest);
      logger.info(
        `[${folderName}]: Moved preview file ${file} to modified folder`,
      );
    } else {
      const dest = path.join(originalPath, file);
      await fs.rename(src, dest);
      logger.info(
        `[${folderName}]: Moved original file ${file} to original folder`,
      );
    }
  }

  // Handle .pts files not caught by regex
  const ptsFiles = rootFiles.filter(
    (f) => f.toLowerCase().endsWith(".pts") && !panoRegex.test(f),
  );
  for (const file of ptsFiles) {
    const src = path.join(mediaFolderPath, file);
    const dest = path.join(modifiedPath, file);
    await fs.rename(src, dest);
    logger.info(`[${folderName}]: Moved pts file ${file} to modified folder`);
  }

  // Move project-title.zip
  if (rootFiles.includes("project-title.zip")) {
    const src = path.join(mediaFolderPath, "project-title.zip");
    const dest = path.join(modifiedPath, "project-title.zip");
    if (src !== dest) {
      await fs.rename(src, dest);
      logger.info(
        `[${folderName}]: Moved project-title.zip to modified folder`,
      );
    }
  }

  // *** NEW: RENAME THE 3 FILES ***
  await renamePanoFiles(modifiedPath, folderName);

  // *** UPDATED: Use renamed ZIP ***
  const zipPath = path.join(modifiedPath, `${folderName}.zip`);
  const extractPath = path.join(s3Folder, `${folderName}-extract-temp`);

  try {
    logger.info(`[${folderName}]: Checking ZIP file at ${zipPath}`);
    const stat = await fs.stat(zipPath);
    if (!stat.isFile() || stat.size === 0) {
      logger.warn(
        `[${folderName}]: ZIP file is missing or empty. Skipping pano.`,
      );
      return null;
    }

    logger.info(`[${folderName}]: Extracting ZIP to ${extractPath}`);
    const zip = new AdmZip(zipPath);
    zip.extractAllTo(extractPath, true);
    logger.info(`[${folderName}]: ZIP extraction completed`);

    // Move tiles folder to s3/tiles
    const originalTilesBase = path.join(extractPath, "app-files", "tiles");
    const subfolders = (
      await fs.readdir(originalTilesBase, { withFileTypes: true })
    ).filter((d) => d.isDirectory());

    // A Marzipano project with several scenes holds one tile folder per
    // scene, and nothing says which one is this pano. Stop before anything
    // reaches MongoDB or R2: on 2026-12-22 a warning here let two panos go
    // live with a thumbnail and no tiles, both with the first scene's view.
    if (subfolders.length !== 1) {
      throw new Error(
        `ZIP has ${subfolders.length} scenes (${subfolders.map((d) => d.name).join(", ")}), expected exactly 1. ` +
          "Export each panorama as its own Marzipano project (reload the Marzipano tool between panoramas).",
      );
    } else {
      const singleTileSubfolder = path.join(
        originalTilesBase,
        subfolders[0].name,
      );
      const s3TilesDest = path.join(s3Folder, "tiles");

      try {
        await fs.rm(s3TilesDest, { recursive: true, force: true });
        logger.info(`[${folderName}]: Deleted existing s3/tiles folder`);
      } catch (err) {
        logger.warn(
          `[${folderName}]: Could not delete existing s3/tiles folder: ${err.message}`,
        );
      }

      await fs.rename(singleTileSubfolder, s3TilesDest);
      logger.info(`[${folderName}]: Moved and renamed tiles to s3/tiles`);

      try {
        await fs.rm(originalTilesBase, { recursive: true, force: true });
        logger.info(`[${folderName}]: Deleted extracted tiles base folder`);
      } catch (err) {
        logger.warn(
          `[${folderName}]: Could not delete extracted tiles base folder: ${err.message}`,
        );
      }
    }

    // Parse data.js
    const dataJsPath = path.join(extractPath, "app-files", "data.js");
    let extractedProperties = null;
    try {
      const dataJsContent = await fs.readFile(dataJsPath, "utf8");
      extractedProperties = parseDataJs(dataJsContent);
      if (extractedProperties) {
        logger.info(
          `[${folderName}]: Extracted levels and initialViewParameters from data.js`,
        );
      } else {
        logger.warn(
          `[${folderName}]: Failed to extract levels or initialViewParameters from data.js`,
        );
      }
    } catch (err) {
      logger.warn(`[${folderName}]: Could not read data.js: ${err.message}`);
    }
    // Without levels the viewer cannot load the tiles at all.
    if (!extractedProperties?.levels?.length) {
      throw new Error("No levels found in the ZIP's app-files/data.js; the pano viewer would not load.");
    }

    // Cleanup extraction folder
    try {
      await fs.rm(extractPath, { recursive: true, force: true });
      logger.info(`[${folderName}]: Deleted extraction folder`);
    } catch (err) {
      logger.warn(
        `[${folderName}]: Could not delete extraction folder: ${err.message}`,
      );
    }
    // Create thumbnail.webp from renamed JPG
    const modifiedFiles = await fs.readdir(modifiedPath);
    const jpgFile = modifiedFiles.find((f) => /\.(jpe?g)$/i.test(f));

    if (!jpgFile) {
      logger.warn(
        `[${folderName}]: No JPG found in modified folder for thumbnail`,
      );
      return extractedProperties;
    }

    const inputPath = path.join(modifiedPath, jpgFile);
    const thumbnailPath = path.join(s3Folder, THUMBNAIL_FILENAME);

    logger.info(`[${folderName}]: Creating thumbnail.webp at ${thumbnailPath}`);

    try {
      await sharp(inputPath)
        .resize({
          width: THUMBNAIL_WIDTH,
          height: THUMBNAIL_HEIGHT,
          fit: "inside",
          // position: sharp.strategy.attention MUST BE REMOVED
        })
        .webp({ quality: THUMBNAIL_QUALITY })
        .toFile(thumbnailPath);

      logger.info(`[${folderName}]: Created thumbnail.webp successfully`);
    } catch (sharpError) {
      logger.error(
        `[${folderName}]: Sharp failed to generate thumbnail - ${sharpError.message}`,
      );
      throw sharpError; // Re-throw to be caught by your main catch block
    }

    return extractedProperties;
  } catch (err) {
    logger.error(
      `[${folderName}]: Error in handlePano processing: ${err.message}`,
      err,
    );
    throw err;
  }
}
