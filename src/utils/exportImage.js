import domtoimage from 'dom-to-image-more'

export async function exportToPng(elementId, filename) {
  try {
    const el = document.getElementById(elementId)
    if (!el) {
      alert('Không tìm thấy phần tử #' + elementId)
      return
    }
    const blob = await domtoimage.toBlob(el, {
      bgcolor: '#f9fafb',
      style: { margin: 0 },
      quality: 1,
      width: el.scrollWidth,
      height: el.scrollHeight,
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${filename}.png`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  } catch (err) {
    console.error('PNG export error:', err)
    alert('Lỗi xuất PNG: ' + err.message)
  }
}

export async function exportToPdf(elementId, filename) {
  try {
    const el = document.getElementById(elementId)
    if (!el) {
      alert('Không tìm thấy phần tử #' + elementId)
      return
    }
    const dataUrl = await domtoimage.toPng(el, {
      bgcolor: '#f9fafb',
      style: { margin: 0 },
      quality: 1,
      width: el.scrollWidth,
      height: el.scrollHeight,
    })

    // Open print window with the image
    const win = window.open('', '_blank')
    win.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>${filename}</title>
        <style>
          @page { margin: 5mm; }
          body { margin: 0; padding: 0; }
          img { max-width: 100%; height: auto; }
        </style>
      </head>
      <body>
        <img src="${dataUrl}" onload="window.print(); window.close();" />
      </body>
      </html>
    `)
    win.document.close()
  } catch (err) {
    console.error('PDF export error:', err)
    alert('Lỗi xuất PDF: ' + err.message)
  }
}
