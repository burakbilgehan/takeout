import JSZip from 'jszip';

/**
 * Extract HTML files from a ZIP archive
 * Looks for files in any "Calls" folder within the ZIP
 */
export async function extractZip(file) {
  const zip = await JSZip.loadAsync(file);
  const files = {};

  // Find all HTML files in Calls directories
  const promises = [];

  zip.forEach((relativePath, zipEntry) => {
    // Look for HTML files that are in a Calls folder
    if (
      !zipEntry.dir &&
      relativePath.endsWith('.html') &&
      (relativePath.includes('/Calls/') || relativePath.startsWith('Calls/'))
    ) {
      promises.push(
        zipEntry.async('string').then(content => {
          // Use just the filename for easier processing
          const filename = relativePath.split('/').pop();
          files[filename] = content;
        })
      );
    }
  });

  await Promise.all(promises);

  return files;
}

/**
 * Download content as a file
 */
export function downloadFile(content, filename, type = 'text/csv') {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

