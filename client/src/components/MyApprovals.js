import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { PDFDocument, rgb } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist/webpack';

// Set up PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;

// Simple PDF Editor
function createPdfEditor(container, fileUrl) {
  let pdfData = null;
  let currentPage = 1;
  let totalPages = 0;
  let pdfDoc = null;
  let scale = 1.5;
  let textElements = [];
  let signatures = [];
  let isRendering = false; // Guard to prevent concurrent rendering
  let hasModifications = false; // Track if there are unsaved modifications
  let pdfImageData = null; // Cached PDF pixels for synchronous redraws during drag
  const signatureCache = {}; // dataUrl -> HTMLImageElement for synchronous drawing

  // Create UI elements
  const wrapper = document.createElement('div');
  wrapper.style.cssText = 'position: relative; border: 1px solid #ccc; background: #f5f5f5; padding: 20px;';

  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display: block; margin: 0 auto; background: white; box-shadow: 0 2px 10px rgba(0,0,0,0.1);';

  const overlay = document.createElement('div');
  overlay.style.cssText = 'position: absolute; top: 20px; left: 20px; right: 20px; bottom: 120px; pointer-events: none; z-index: 10;';
  

  
  // Variables for editing functionality
  let selectedElement = null;
  let isDragging = false;
  let isResizing = false;
  let dragOffset = { x: 0, y: 0 };

  const controls = document.createElement('div');
  controls.style.cssText = 'margin-top: 15px; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; pointer-events: auto !important; z-index: 9999; position: relative; background: white; padding: 10px; border-radius: 4px;';

  // Text input controls
  const textInput = document.createElement('input');
  textInput.type = 'text';
  textInput.placeholder = 'Enter text to add';
  textInput.style.cssText = 'padding: 8px; border: 1px solid #ccc; border-radius: 4px; flex: 1; min-width: 200px; position: relative; z-index: 10000; pointer-events: auto !important; user-select: text; cursor: text;';
  textInput.setAttribute('tabindex', '0');  // Ensure focusability
  textInput.setAttribute('autocomplete', 'off');
  
  // Add focus and input event listeners
  textInput.onfocus = () => {
    textInput.style.borderColor = '#007bff';
    textInput.style.backgroundColor = '#f8f9ff'; // Visual confirmation
  };
  
  textInput.onblur = () => {
    textInput.style.borderColor = '#ccc';
    textInput.style.backgroundColor = '#fff';
  };
  
  textInput.oninput = (e) => {
    // Visual feedback - change border color when there's text
    if (e.target.value.trim()) {
      textInput.style.borderColor = '#28a745'; // Green when there's text
    } else {
      textInput.style.borderColor = '#ccc'; // Gray when empty
    }
  };
  
  textInput.onclick = (e) => {
    e.stopPropagation();
    e.preventDefault();
    textInput.focus();
  };
  
  // Additional event to ensure focus works
  textInput.onmousedown = (e) => {
    e.stopPropagation();
  };

  const fontSizeSelect = document.createElement('select');
  fontSizeSelect.style.cssText = 'padding: 8px; border: 1px solid #ccc; border-radius: 4px; z-index: 10000; pointer-events: auto !important; cursor: pointer;';
  [12, 14, 16, 18, 20, 24, 28, 32].forEach(size => {
    const option = document.createElement('option');
    option.value = size;
    option.textContent = `${size}px`;
    if (size === 16) option.selected = true;
    fontSizeSelect.appendChild(option);
  });

  const colorInput = document.createElement('input');
  colorInput.type = 'color';
  colorInput.value = '#000000';
  colorInput.style.cssText = 'width: 40px; height: 40px; border: none; border-radius: 4px; cursor: pointer; z-index: 10000; pointer-events: auto !important;';

  // Navigation controls
  const prevBtn = document.createElement('button');
  prevBtn.textContent = '← Prev';
  prevBtn.style.cssText = 'padding: 8px 12px; background: #007bff; color: white; border: none; border-radius: 4px; cursor: pointer;';

  const pageInfo = document.createElement('span');
  pageInfo.style.cssText = 'padding: 8px; font-weight: bold;';

  const nextBtn = document.createElement('button');
  nextBtn.textContent = 'Next →';
  nextBtn.style.cssText = 'padding: 8px 12px; background: #007bff; color: white; border: none; border-radius: 4px; cursor: pointer;';

  // Action buttons
  const addTextBtn = document.createElement('button');
  addTextBtn.textContent = 'Add Text';
  addTextBtn.style.cssText = 'padding: 8px 12px; background: #28a745; color: white; border: none; border-radius: 4px; cursor: pointer;';

  const addSignBtn = document.createElement('button');
  addSignBtn.textContent = 'Add Signature';
  addSignBtn.style.cssText = 'padding: 8px 12px; background: #17a2b8; color: white; border: none; border-radius: 4px; cursor: pointer;';

  const deleteBtn = document.createElement('button');
  deleteBtn.textContent = 'Delete Selected';
  deleteBtn.style.cssText = 'padding: 8px 12px; background: #fd7e14; color: white; border: none; border-radius: 4px; cursor: pointer; display: none;';

  const saveBtn = document.createElement('button');
  saveBtn.textContent = 'No Changes to Save';
  saveBtn.style.cssText = 'padding: 8px 12px; background: #6c757d; color: white; border: none; border-radius: 4px; cursor: not-allowed;';
  saveBtn.disabled = true;




  // Create a container specifically for the PDF area
  const pdfContainer = document.createElement('div');
  pdfContainer.style.cssText = 'position: relative; margin-bottom: 15px;';
  pdfContainer.appendChild(canvas);
  pdfContainer.appendChild(overlay);

  // Assemble UI
  wrapper.appendChild(pdfContainer);
  controls.appendChild(textInput);
  controls.appendChild(fontSizeSelect);
  controls.appendChild(colorInput);
  controls.appendChild(addTextBtn);
  controls.appendChild(addSignBtn);
  controls.appendChild(deleteBtn);
  controls.appendChild(prevBtn);
  controls.appendChild(pageInfo);
  controls.appendChild(nextBtn);
  controls.appendChild(saveBtn);
  wrapper.appendChild(controls);

  container.innerHTML = '';
  container.appendChild(wrapper);

  // Load and render PDF
  async function loadPdf() {
    try {
      const response = await fetch(fileUrl);
      const arrayBuffer = await response.arrayBuffer();
      // Create a copy of the ArrayBuffer to prevent detachment issues
      pdfData = arrayBuffer.slice();
      
      // Use a separate copy for PDF.js to prevent the original from being detached
      const pdfDataForRendering = arrayBuffer.slice();
      pdfDoc = await pdfjsLib.getDocument({ data: new Uint8Array(pdfDataForRendering) }).promise;
      totalPages = pdfDoc.numPages;
      
      await renderPage();
    } catch (error) {
      console.error('Error loading PDF:', error);
      container.innerHTML = '<div style="color: red; padding: 20px;">Error loading PDF</div>';
    }
  }

  async function renderPage() {
    if (!pdfDoc || isRendering) return;

    isRendering = true;
    try {
      const page = await pdfDoc.getPage(currentPage);
      const viewport = page.getViewport({ scale });
      
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      
      const context = canvas.getContext('2d');
      await page.render({
        canvasContext: context,
        viewport: viewport
      }).promise;
    } finally {
      isRendering = false;
    }

    // Update page info
    pageInfo.textContent = `Page ${currentPage} of ${totalPages}`;
    prevBtn.disabled = currentPage <= 1;
    nextBtn.disabled = currentPage >= totalPages;

    // Render text elements and signatures for current page after basic render is done
    setTimeout(() => renderElements(), 0);
  }

  async function renderElements() {
    if (isRendering) return; // Prevent concurrent rendering
    
    isRendering = true;
    try {
      const context = canvas.getContext('2d');
      
      // Clear canvas first
      context.clearRect(0, 0, canvas.width, canvas.height);
      
      // Re-render the PDF page first
      if (pdfDoc) {
        const page = await pdfDoc.getPage(currentPage);
        const viewport = page.getViewport({ scale });
        await page.render({
          canvasContext: context,
          viewport: viewport
        }).promise;
      }
    } catch (error) {
      console.error('Error rendering PDF page:', error);
      isRendering = false;
      return;
    }
    
    // Get context again after PDF render is complete
    const context = canvas.getContext('2d');

    // Cache the PDF-only pixels so drag redraws don't need an async re-render
    pdfImageData = context.getImageData(0, 0, canvas.width, canvas.height);

    // Render text elements
    const pageTextElements = textElements.filter(el => el.page === currentPage);
    pageTextElements.forEach((el, index) => {
      context.font = `${el.fontSize}px Arial`;
      context.fillStyle = el.color;
      context.fillText(el.text, el.x, el.y);
    });
    
    // Render signatures
    const pageSignatures = signatures.filter(sig => sig.page === currentPage);
    const signaturePromises = pageSignatures.map(sig => {
      return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          context.drawImage(img, sig.x, sig.y, sig.width || 200, sig.height || 100);
          resolve();
        };
        img.src = sig.dataUrl;
      });
    });
    
    // Wait for all signatures to load
    await Promise.all(signaturePromises);
    
    // Draw selection handles after everything is rendered
    if (selectedElement) {
      if (selectedElement.type === 'text') {
        const el = pageTextElements[pageTextElements.findIndex(item => textElements.indexOf(item) === selectedElement.index)];
        if (el) {
          context.font = `${el.fontSize}px Arial`;
          const width = context.measureText(el.text).width;
          // For text: y is baseline, so we need to adjust for the actual text box
          drawTextSelectionHandles(context, el.x, el.y, width, el.fontSize);
        }
      } else if (selectedElement.type === 'signature') {
        const sig = pageSignatures[pageSignatures.findIndex(item => signatures.indexOf(item) === selectedElement.index)];
        if (sig) {
          // For signatures: x,y is top-left corner
          drawSignatureSelectionHandles(context, sig.x, sig.y, sig.width || 200, sig.height || 100);
        }
      }
    }
    
    // Reset rendering flag
    isRendering = false;
  }
  
  // Synchronous redraw used during drag — restores cached PDF pixels then draws annotations
  function redrawAnnotations() {
    if (!pdfImageData) return;
    const context = canvas.getContext('2d');
    context.putImageData(pdfImageData, 0, 0);

    const pageTextElements = textElements.filter(el => el.page === currentPage);
    pageTextElements.forEach(el => {
      context.font = `${el.fontSize}px Arial`;
      context.fillStyle = el.color;
      context.fillText(el.text, el.x, el.y);
    });

    const pageSignatures = signatures.filter(sig => sig.page === currentPage);
    pageSignatures.forEach(sig => {
      const img = signatureCache[sig.dataUrl];
      if (img && img.complete) {
        context.drawImage(img, sig.x, sig.y, sig.width || 200, sig.height || 100);
      }
    });

    if (selectedElement) {
      if (selectedElement.type === 'text') {
        const el = textElements[selectedElement.index];
        if (el && el.page === currentPage) {
          context.font = `${el.fontSize}px Arial`;
          const width = context.measureText(el.text).width;
          drawTextSelectionHandles(context, el.x, el.y, width, el.fontSize);
        }
      } else if (selectedElement.type === 'signature') {
        const sig = signatures[selectedElement.index];
        if (sig && sig.page === currentPage) {
          drawSignatureSelectionHandles(context, sig.x, sig.y, sig.width || 200, sig.height || 100);
        }
      }
    }
  }

  function drawTextSelectionHandles(context, x, y, width, fontSize) {
    const handleSize = 8;
    const padding = 2;
    context.strokeStyle = '#0066cc';
    context.fillStyle = '#0066cc';
    context.lineWidth = 2;
    
    // For text: y is the baseline, so we need to draw the box above it
    const textTop = y - fontSize;
    const textBottom = y;
    
    // Draw selection border around the text
    context.strokeRect(x - padding, textTop - padding, width + (padding * 2), fontSize + (padding * 2));
    
    // Draw corner handles
    const handles = [
      { x: x - handleSize/2 - padding, y: textTop - handleSize/2 - padding }, // top-left
      { x: x + width + padding - handleSize/2, y: textTop - handleSize/2 - padding }, // top-right
      { x: x - handleSize/2 - padding, y: textBottom + padding - handleSize/2 }, // bottom-left
      { x: x + width + padding - handleSize/2, y: textBottom + padding - handleSize/2 } // bottom-right
    ];
    
    handles.forEach(handle => {
      // Draw white background for better visibility
      context.fillStyle = '#ffffff';
      context.fillRect(handle.x, handle.y, handleSize, handleSize);
      // Draw blue border
      context.strokeStyle = '#0066cc';
      context.strokeRect(handle.x, handle.y, handleSize, handleSize);
    });
  }
  
  function drawSignatureSelectionHandles(context, x, y, width, height) {
    const handleSize = 8;
    const padding = 2;
    context.strokeStyle = '#0066cc';
    context.fillStyle = '#0066cc';
    context.lineWidth = 2;
    
    // For signatures: x,y is top-left corner
    // Draw selection border around the signature
    context.strokeRect(x - padding, y - padding, width + (padding * 2), height + (padding * 2));
    
    // Draw corner handles
    const handles = [
      { x: x - handleSize/2 - padding, y: y - handleSize/2 - padding }, // top-left
      { x: x + width + padding - handleSize/2, y: y - handleSize/2 - padding }, // top-right
      { x: x - handleSize/2 - padding, y: y + height + padding - handleSize/2 }, // bottom-left
      { x: x + width + padding - handleSize/2, y: y + height + padding - handleSize/2 } // bottom-right
    ];
    
    handles.forEach(handle => {
      // Draw white background for better visibility
      context.fillStyle = '#ffffff';
      context.fillRect(handle.x, handle.y, handleSize, handleSize);
      // Draw blue border
      context.strokeStyle = '#0066cc';
      context.strokeRect(handle.x, handle.y, handleSize, handleSize);
    });
  }

  // Event handlers
  let isAddingText = false;
  let isAddingSignature = false;
  
  // Helper function to reset text addition mode
  function resetTextAdditionMode() {
    isAddingText = false;
    overlay.style.cursor = 'default';
    overlay.style.pointerEvents = 'none';
    addTextBtn.textContent = 'Add Text';
    addTextBtn.style.background = '#28a745';
  }

  // Helper function to update save button state
  function updateSaveButtonState() {
    if (hasModifications) {
      saveBtn.textContent = '💾 Save Changes';
      saveBtn.style.background = '#dc3545';
      saveBtn.style.fontWeight = 'bold';
      saveBtn.style.cursor = 'pointer';
      saveBtn.disabled = false;
    } else if (textElements.length > 0 || signatures.length > 0) {
      saveBtn.textContent = '✅ Changes Saved';
      saveBtn.style.background = '#28a745';
      saveBtn.style.fontWeight = 'normal';
      saveBtn.style.cursor = 'pointer';
      saveBtn.disabled = false;
    } else {
      saveBtn.textContent = 'No Changes to Save';
      saveBtn.style.background = '#6c757d';
      saveBtn.style.fontWeight = 'normal';
      saveBtn.style.cursor = 'not-allowed';
      saveBtn.disabled = true;
    }
  }

  addTextBtn.onclick = () => {
    if (!textInput.value.trim()) {
      alert('Please enter text first');
      setTimeout(() => {
        textInput.focus();
      }, 100);
      return;
    }
    
    isAddingText = true;
    overlay.style.cursor = 'crosshair';
    overlay.style.pointerEvents = 'all';
    addTextBtn.textContent = 'Click on PDF to place text (ESC to cancel)';
    addTextBtn.style.background = '#fd7e14'; // Orange to indicate active mode
  };

  addSignBtn.onclick = () => {
    createSignaturePad();
  };

  // Enhanced mouse event handlers
  function getMousePos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    };
  }
  
  function findElementAt(x, y) {
    // Check text elements
    const pageTextElements = textElements.filter(el => el.page === currentPage);
    for (let i = pageTextElements.length - 1; i >= 0; i--) {
      const el = pageTextElements[i];
      const context = canvas.getContext('2d');
      context.font = `${el.fontSize}px Arial`;
      const width = context.measureText(el.text).width;
      
      if (x >= el.x && x <= el.x + width && y >= el.y - el.fontSize && y <= el.y) {
        return { type: 'text', index: textElements.indexOf(el), element: el };
      }
    }
    
    // Check signatures
    const pageSignatures = signatures.filter(sig => sig.page === currentPage);
    for (let i = pageSignatures.length - 1; i >= 0; i--) {
      const sig = pageSignatures[i];
      const width = sig.width || 200;
      const height = sig.height || 100;
      
      if (x >= sig.x && x <= sig.x + width && y >= sig.y && y <= sig.y + height) {
        return { type: 'signature', index: signatures.indexOf(sig), element: sig };
      }
    }
    
    return null;
  }
  
  // Add click handler for overlay when adding text
  overlay.onclick = (e) => {
    if (isAddingText) {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      
      const newTextElement = {
        text: textInput.value,
        x: x,
        y: y,
        fontSize: parseInt(fontSizeSelect.value),
        color: colorInput.value,
        page: currentPage
      };
      
      textElements.push(newTextElement);
      hasModifications = true; // Mark as modified
      updateSaveButtonState();
      renderElements();
      resetTextAdditionMode();
      textInput.value = '';
      
      // Show feedback
      showNotification(`Text "${newTextElement.text}" added to page ${currentPage}`, 'success');
    }
  };

  canvas.onmousedown = (e) => {
    if (isAddingText) return;

    const pos = getMousePos(e);
    const element = findElementAt(pos.x, pos.y);

    if (element) {
      selectedElement = element;
      isDragging = true;
      dragOffset.x = pos.x - element.element.x;
      dragOffset.y = pos.y - element.element.y;
      deleteBtn.style.display = 'inline-block';
      renderElements();
    } else {
      selectedElement = null;
      deleteBtn.style.display = 'none';
      renderElements();
    }
  };
  
  canvas.onmousemove = (e) => {
    // Don't handle mouse move when adding text
    if (isAddingText) return;
    
    const pos = getMousePos(e);
    
    if (isDragging && selectedElement) {
      const newX = pos.x - dragOffset.x;
      const newY = pos.y - dragOffset.y;

      if (selectedElement.type === 'text') {
        textElements[selectedElement.index].x = newX;
        textElements[selectedElement.index].y = newY;
      } else if (selectedElement.type === 'signature') {
        signatures[selectedElement.index].x = newX;
        signatures[selectedElement.index].y = newY;
      }

      hasModifications = true;
      updateSaveButtonState();
      redrawAnnotations();
    } else {
      const element = findElementAt(pos.x, pos.y);
      canvas.style.cursor = element ? 'move' : 'default';
    }
  };
  
  canvas.onmouseup = () => {
    if (isAddingText) return;
    isDragging = false;
    isResizing = false;
  };
  
  // Prevent context menu on canvas
  canvas.oncontextmenu = (e) => e.preventDefault();
  
  // Double-click to edit text
  canvas.ondblclick = (e) => {
    const pos = getMousePos(e);
    const element = findElementAt(pos.x, pos.y);
    
    if (element && element.type === 'text') {
      const textEl = element.element;
      const newText = prompt('Edit text:', textEl.text);
      
      if (newText !== null) {
        textElements[element.index].text = newText;
        hasModifications = true; // Mark as modified when editing text
        updateSaveButtonState();
        renderElements();
      }
    }
  };
  
  // Keyboard support
  document.addEventListener('keydown', (e) => {
    // Handle escape key to cancel text addition mode
    if (e.key === 'Escape' && isAddingText) {
      resetTextAdditionMode();
      return;
    }
    
    // Don't interfere with text input when it's focused
    if (e.target === textInput) return;
    
    if (!selectedElement) return;
    
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      
      let deletedItem = '';
      if (selectedElement.type === 'text') {
        deletedItem = `text "${textElements[selectedElement.index].text}"`;
        textElements.splice(selectedElement.index, 1);
      } else if (selectedElement.type === 'signature') {
        deletedItem = 'signature';
        signatures.splice(selectedElement.index, 1);
      }
      
      hasModifications = true; // Mark as modified when deleting elements
      updateSaveButtonState();
      selectedElement = null;
      deleteBtn.style.display = 'none';
      renderElements();
      
      // Show feedback
      showNotification(`Deleted ${deletedItem}`, 'info');
    }
  });

  prevBtn.onclick = () => {
    if (currentPage > 1) {
      currentPage--;
      renderPage();
    }
  };

  nextBtn.onclick = () => {
    if (currentPage < totalPages) {
      currentPage++;
      renderPage();
    }
  };
  
  deleteBtn.onclick = () => {
    if (selectedElement) {
      let deletedItem = '';
      if (selectedElement.type === 'text') {
        deletedItem = `text "${textElements[selectedElement.index].text}"`;
        textElements.splice(selectedElement.index, 1);
      } else if (selectedElement.type === 'signature') {
        deletedItem = 'signature';
        signatures.splice(selectedElement.index, 1);
      }
      
      hasModifications = true; // Mark as modified when deleting elements
      updateSaveButtonState();
      selectedElement = null;
      deleteBtn.style.display = 'none';
      renderElements();
      
      // Show feedback
      showNotification(`Deleted ${deletedItem}`, 'info');
    }
  };

  // Store the generated PDF for later use
  let editedPdfBlob = null;

  saveBtn.onclick = async () => {
    if (!pdfData) {
      alert('No PDF data available to save');
      return;
    }
    
    // Show saving indicator
    const originalText = saveBtn.textContent;
    saveBtn.textContent = 'Saving...';
    saveBtn.disabled = true;
    
    try {
      // Ensure we have a valid ArrayBuffer and create a fresh copy
      if (!pdfData || pdfData.byteLength === 0) {
        throw new Error('No valid PDF data available');
      }
      
      // Create a fresh copy of the PDF data to avoid detached ArrayBuffer issues
      const freshPdfData = pdfData.slice();
      const pdfDoc = await PDFDocument.load(freshPdfData);
      
      // Add text elements
      textElements.forEach(el => {
        const page = pdfDoc.getPage(el.page - 1);
        const { height } = page.getSize();
        
        page.drawText(el.text, {
          x: el.x / scale,
          y: height - (el.y / scale),
          size: el.fontSize / scale,
          color: rgb(
            parseInt(el.color.substr(1,2), 16) / 255,
            parseInt(el.color.substr(3,2), 16) / 255,
            parseInt(el.color.substr(5,2), 16) / 255
          )
        });
      });

      // Add signatures
      for (const sig of signatures) {
        const page = pdfDoc.getPage(sig.page - 1);
        const { height } = page.getSize();
        
        const imageBytes = await fetch(sig.dataUrl).then(res => res.arrayBuffer());
        const image = await pdfDoc.embedPng(imageBytes);
        
        page.drawImage(image, {
          x: sig.x / scale,
          y: height - (sig.y / scale) - (100 / scale),
          width: 200 / scale,
          height: 100 / scale
        });
      }
      
      const pdfBytes = await pdfDoc.save();
      editedPdfBlob = new Blob([pdfBytes], { type: 'application/pdf' });
      
      // Reset modifications flag since we've saved
      hasModifications = false;
      updateSaveButtonState();
      
      // Create or update download button
      let downloadBtn = controls.querySelector('[data-download-btn]');
      if (!downloadBtn) {
        downloadBtn = document.createElement('button');
        downloadBtn.setAttribute('data-download-btn', 'true');
        controls.appendChild(downloadBtn);
      }
      
      downloadBtn.textContent = '📥 Download Edited PDF';
      downloadBtn.style.cssText = 'padding: 8px 12px; background: #007bff; color: white; border: none; border-radius: 4px; cursor: pointer; margin-left: 10px; font-weight: bold; animation: pulse 2s;';
      downloadBtn.onclick = () => {
        const url = URL.createObjectURL(editedPdfBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `edited-${Date.now()}.pdf`;
        a.click();
        URL.revokeObjectURL(url);
        
        // Provide feedback
        const originalDownloadText = downloadBtn.textContent;
        downloadBtn.textContent = '✅ Downloaded!';
        downloadBtn.style.background = '#28a745';
        setTimeout(() => {
          downloadBtn.textContent = originalDownloadText;
          downloadBtn.style.background = '#007bff';
        }, 2000);
      };
      
      // Show success message with more details
      const elementsCount = textElements.length + signatures.length;
      let message = 'PDF saved successfully! ';
      if (elementsCount > 0) {
        message += `Your ${elementsCount} modification${elementsCount > 1 ? 's' : ''} (${textElements.length} text element${textElements.length !== 1 ? 's' : ''}, ${signatures.length} signature${signatures.length !== 1 ? 's' : ''}) have been applied. `;
      }
      message += 'You can now download the edited PDF or proceed with approval/rejection.';
      
      // Create a custom notification instead of alert
      showNotification(message, 'success');
      
    } catch (error) {
      console.error('Error saving PDF:', error);
      showNotification('Error saving PDF: ' + error.message, 'error');
    } finally {
      saveBtn.disabled = false;
    }
  };

  // Notification function for better user feedback
  function showNotification(message, type = 'info') {
    // Remove existing notification if any
    const existingNotification = document.querySelector('[data-pdf-notification]');
    if (existingNotification) {
      existingNotification.remove();
    }
    
    const notification = document.createElement('div');
    notification.setAttribute('data-pdf-notification', 'true');
    notification.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      max-width: 400px;
      padding: 15px 20px;
      border-radius: 6px;
      color: white;
      font-weight: 500;
      z-index: 10000;
      box-shadow: 0 4px 12px rgba(0,0,0,0.2);
      transform: translateX(100%);
      transition: transform 0.3s ease-in-out;
      ${type === 'success' ? 'background: #28a745;' : type === 'error' ? 'background: #dc3545;' : 'background: #007bff;'}
    `;
    notification.textContent = message;
    
    document.body.appendChild(notification);
    
    // Slide in
    setTimeout(() => {
      notification.style.transform = 'translateX(0)';
    }, 100);
    
    // Auto-remove after 5 seconds
    setTimeout(() => {
      notification.style.transform = 'translateX(100%)';
      setTimeout(() => {
        if (notification.parentNode) {
          notification.remove();
        }
      }, 300);
    }, 5000);
  }

  // Auto-save function to generate PDF if there are modifications
  async function autoSavePdf() {
    console.log('autoSavePdf called - pdfData exists:', !!pdfData);
    console.log('hasModifications:', hasModifications);
    console.log('textElements count:', textElements.length);
    console.log('signatures count:', signatures.length);
    
    if (!pdfData) return editedPdfBlob;
    
    // If no modifications but we have text or signatures, treat as modified
    if (!hasModifications && (textElements.length > 0 || signatures.length > 0)) {
      hasModifications = true;
      console.log('Setting hasModifications to true due to existing elements');
    }
    
    // If still no modifications, return existing blob
    if (!hasModifications) {
      console.log('No modifications detected, returning existing blob');
      return editedPdfBlob;
    }
    
    try {
      // Ensure we have a valid ArrayBuffer and create a fresh copy
      if (!pdfData || pdfData.byteLength === 0) {
        throw new Error('No valid PDF data available');
      }
      
      // Create a fresh copy of the PDF data to avoid detached ArrayBuffer issues
      const freshPdfData = pdfData.slice();
      const pdfDoc = await PDFDocument.load(freshPdfData);
      
      // Add text elements
      textElements.forEach(el => {
        const page = pdfDoc.getPage(el.page - 1);
        const { height } = page.getSize();
        
        page.drawText(el.text, {
          x: el.x / scale,
          y: height - (el.y / scale),
          size: el.fontSize / scale,
          color: rgb(
            parseInt(el.color.substr(1,2), 16) / 255,
            parseInt(el.color.substr(3,2), 16) / 255,
            parseInt(el.color.substr(5,2), 16) / 255
          )
        });
      });

      // Add signatures
      for (const sig of signatures) {
        const page = pdfDoc.getPage(sig.page - 1);
        const { height } = page.getSize();
        
        const imageBytes = await fetch(sig.dataUrl).then(res => res.arrayBuffer());
        const image = await pdfDoc.embedPng(imageBytes);
        
        page.drawImage(image, {
          x: sig.x / scale,
          y: height - (sig.y / scale),
          width: 200 / scale,
          height: 100 / scale
        });
      }
      
      const pdfBytes = await pdfDoc.save();
      editedPdfBlob = new Blob([pdfBytes], { type: 'application/pdf' });
      hasModifications = false; // Reset flag
      updateSaveButtonState();
      
      console.log('Auto-saved PDF with modifications - blob size:', editedPdfBlob.size);
      console.log('Text elements added:', textElements.length);
      console.log('Signatures added:', signatures.length);
      return editedPdfBlob;
    } catch (error) {
      console.error('Error auto-saving PDF:', error);
      return editedPdfBlob;
    }
  }

  // Return function to get the edited PDF blob
  container.getEditedPdf = () => editedPdfBlob;
  
  // Return function to get edited PDF with auto-save
  container.getEditedPdfWithAutoSave = autoSavePdf;

  function createSignaturePad() {
    const modal = document.createElement('div');
    modal.style.cssText = 'position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center; z-index: 1000;';
    
    const pad = document.createElement('div');
    pad.style.cssText = 'background: white; padding: 20px; border-radius: 8px; box-shadow: 0 4px 20px rgba(0,0,0,0.3);';
    
    const title = document.createElement('h3');
    title.textContent = 'Draw Your Signature';
    title.style.cssText = 'margin: 0 0 15px 0; text-align: center;';
    
    const sigCanvas = document.createElement('canvas');
    sigCanvas.width = 400;
    sigCanvas.height = 200;
    sigCanvas.style.cssText = 'border: 1px solid #ccc; background: white; cursor: crosshair;';
    
    const btnContainer = document.createElement('div');
    btnContainer.style.cssText = 'margin-top: 15px; display: flex; gap: 10px; justify-content: center;';
    
    const clearBtn = document.createElement('button');
    clearBtn.textContent = 'Clear';
    clearBtn.style.cssText = 'padding: 8px 16px; background: #6c757d; color: white; border: none; border-radius: 4px; cursor: pointer;';
    
    const saveSignBtn = document.createElement('button');
    saveSignBtn.textContent = 'Save';
    saveSignBtn.style.cssText = 'padding: 8px 16px; background: #28a745; color: white; border: none; border-radius: 4px; cursor: pointer;';
    
    const cancelBtn = document.createElement('button');
    cancelBtn.textContent = 'Cancel';
    cancelBtn.style.cssText = 'padding: 8px 16px; background: #dc3545; color: white; border: none; border-radius: 4px; cursor: pointer;';
    
    btnContainer.appendChild(clearBtn);
    btnContainer.appendChild(saveSignBtn);
    btnContainer.appendChild(cancelBtn);
    
    pad.appendChild(title);
    pad.appendChild(sigCanvas);
    pad.appendChild(btnContainer);
    modal.appendChild(pad);
    document.body.appendChild(modal);
    
    // Signature drawing logic
    const ctx = sigCanvas.getContext('2d');
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 2;
    
    let drawing = false;
    
    sigCanvas.onmousedown = (e) => {
      drawing = true;
      ctx.beginPath();
      ctx.moveTo(e.offsetX, e.offsetY);
    };
    
    sigCanvas.onmousemove = (e) => {
      if (drawing) {
        ctx.lineTo(e.offsetX, e.offsetY);
        ctx.stroke();
      }
    };
    
    sigCanvas.onmouseup = () => drawing = false;
    
    clearBtn.onclick = () => {
      ctx.clearRect(0, 0, sigCanvas.width, sigCanvas.height);
    };
    
    saveSignBtn.onclick = () => {
      const dataUrl = sigCanvas.toDataURL();
      isAddingSignature = true;
      overlay.style.cursor = 'crosshair';
      overlay.style.pointerEvents = 'all';
      
      const tempHandler = (e) => {
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        signatures.push({
          dataUrl: dataUrl,
          x: x,
          y: y,
          width: 200,
          height: 100,
          page: currentPage
        });

        // Pre-cache the image so drag redraws can use it synchronously
        if (!signatureCache[dataUrl]) {
          const cachedImg = new Image();
          cachedImg.src = dataUrl;
          signatureCache[dataUrl] = cachedImg;
        }

        hasModifications = true; // Mark as modified
        updateSaveButtonState();
        
        renderPage();
        
        // Show feedback
        showNotification(`Signature added to page ${currentPage}`, 'success');
        isAddingSignature = false;
        overlay.style.cursor = 'default';
        overlay.style.pointerEvents = 'none';
        overlay.removeEventListener('click', tempHandler);
      };
      
      overlay.addEventListener('click', tempHandler);
      document.body.removeChild(modal);
    };
    
    cancelBtn.onclick = () => {
      document.body.removeChild(modal);
    };
  }

  // Initialize
  loadPdf();
  
  // Initialize save button state
  updateSaveButtonState();
}

function roleName(role) {
  if (role === 'vp')  return 'Vice Presidents';
  if (role === 'cfo') return 'Chief Financial Officer';
  return role.charAt(0).toUpperCase() + role.slice(1) + 's';
}

const MyApprovals = ({ user }) => {
  const [approvals, setApprovals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedApproval, setSelectedApproval] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [availableApprovers, setAvailableApprovers] = useState([]);
  const [selectedNextApprover, setSelectedNextApprover] = useState('');
  const [showNextApproverSelection, setShowNextApproverSelection] = useState(false);
  const [showRejectionDialog, setShowRejectionDialog] = useState(false);
  const [approvalNotes, setApprovalNotes] = useState('');
  const pdfEditorContainerRef = useRef(null);

  useEffect(() => {
    fetchApprovals();
  }, []);

  useEffect(() => {
    if (modalOpen && selectedApproval && selectedApproval.attachment_path && pdfEditorContainerRef.current) {
      const fileUrl = `/api/files/${selectedApproval.attachment_path}`;
      createPdfEditor(pdfEditorContainerRef.current, fileUrl);
    }
  }, [modalOpen, selectedApproval]);

  const fetchApprovals = async () => {
    try {
      const response = await axios.get('/api/approvals/pending');
      setApprovals(response.data);
    } catch (error) {
      console.error('Error fetching approvals:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchAvailableApprovers = async () => {
    try {
      const response = await axios.get('/api/users/approvers');
      setAvailableApprovers(response.data);
    } catch (error) {
      console.error('Error fetching approvers:', error);
      setAvailableApprovers([]);
    }
  };

  const handleApprovalAction = async (approvalId, status, comments = '') => {
    setActionLoading(true);
    try {
      // Get the edited PDF, auto-saving if there are unsaved modifications
      let editedPdf = null;
      
      console.log('Checking for PDF edits...');
      console.log('PDF editor container exists:', !!pdfEditorContainerRef.current);
      console.log('Auto-save function exists:', !!pdfEditorContainerRef.current?.getEditedPdfWithAutoSave);
      
      if (pdfEditorContainerRef.current?.getEditedPdfWithAutoSave) {
        // Use auto-save function that will generate PDF if there are modifications
        editedPdf = await pdfEditorContainerRef.current.getEditedPdfWithAutoSave();
        console.log('Auto-save result:', editedPdf ? 'PDF generated' : 'No PDF generated');
      } else if (pdfEditorContainerRef.current?.getEditedPdf) {
        // Fallback to regular method
        editedPdf = pdfEditorContainerRef.current.getEditedPdf();
        console.log('Regular save result:', editedPdf ? 'PDF exists' : 'No PDF exists');
      }
      
      const formData = new FormData();
      formData.append('status', status);
      formData.append('comments', comments || '');
      
      // Add next approver if status is approved and one is selected
      if (status === 'approved' && selectedNextApprover) {
        formData.append('nextApproverId', selectedNextApprover);
      }
      
      if (editedPdf) {
        formData.append('editedPdf', editedPdf, `edited-${selectedApproval.attachment_path || 'document.pdf'}`);
        console.log('Sending edited PDF with approval');
      } else {
        console.log('No edited PDF to send');
        // Force a final attempt to generate PDF if we have any elements
        if (pdfEditorContainerRef.current?.getEditedPdfWithAutoSave) {
          try {
            const forcedPdf = await pdfEditorContainerRef.current.getEditedPdfWithAutoSave();
            if (forcedPdf) {
              formData.append('editedPdf', forcedPdf, `edited-${selectedApproval.attachment_path || 'document.pdf'}`);
              console.log('Force-generated and sending PDF with approval');
            }
          } catch (error) {
            console.error('Error force-generating PDF:', error);
          }
        }
      }
      
      const response = await axios.put(`/api/approvals/${approvalId}`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });
      
      setModalOpen(false);
      setSelectedApproval(null);
      setSelectedNextApprover('');
      setShowNextApproverSelection(false);
      setApprovalNotes('');
      fetchApprovals();
      
      let message = `Request ${status} successfully!`;
      if (status === 'approved' && response.data.nextApproverAdded) {
        const nextApprover = availableApprovers.find(a => a.id === parseInt(selectedNextApprover));
        message += ` Forwarded to ${nextApprover?.name || 'next approver'}.`;
      } else if (status === 'rejected') {
        message = 'Request rejected and notification sent to the original submitter.';
      }
      alert(message);
    } catch (error) {
      console.error('Error updating approval:', error);
      console.error('Error response:', error.response);
      console.error('Error message:', error.message);
      
      let errorMessage = 'Failed to update approval';
      if (error.response?.data?.error) {
        errorMessage += ': ' + error.response.data.error;
      } else if (error.response?.data?.errors) {
        errorMessage += ': ' + error.response.data.errors.map(e => e.msg).join(', ');
      } else if (error.message) {
        errorMessage += ': ' + error.message;
      }
      
      alert(errorMessage);
    } finally {
      setActionLoading(false);
    }
  };

  const openApprovalModal = async (approval) => {
    setSelectedApproval(approval);
    setModalOpen(true);
    // Fetch available approvers when modal opens
    await fetchAvailableApprovers();
  };

  const handleApproveClick = () => {
    if (availableApprovers.length > 0) {
      setShowNextApproverSelection(true);
    } else {
      // No available approvers, proceed with normal approval
      handleApprovalAction(selectedApproval.id, 'approved', approvalNotes);
    }
  };

  const confirmApproval = () => {
    handleApprovalAction(selectedApproval.id, 'approved', approvalNotes);
  };

  const handleRejectClick = () => {
    setShowRejectionDialog(true);
  };

  const confirmRejection = () => {
    handleApprovalAction(selectedApproval.id, 'rejected', approvalNotes);
    setShowRejectionDialog(false);
  };

  const cancelRejection = () => {
    setShowRejectionDialog(false);
  };

  if (loading) {
    return <div className="loading-wrap"><div className="spinner" /></div>;
  }

  const approverGroups = availableApprovers.reduce((groups, a) => {
    if (!groups[a.role]) groups[a.role] = [];
    groups[a.role].push(a);
    return groups;
  }, {});

  return (
    <div className="page-enter">
      <div className="page-header">
        <h1 className="page-title">My Approvals</h1>
        <p className="page-subtitle">Pending requests waiting for your review</p>
      </div>

      <div className="table-container">
        {approvals.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-title">All caught up</div>
            <div className="empty-state-desc">No requests are waiting for your approval.</div>
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Title</th>
                <th>Requester</th>
                <th>Amount</th>
                <th>Category</th>
                <th>Date</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {approvals.map(a => (
                <tr key={a.id}>
                  <td className="td-primary">{a.title}</td>
                  <td className="td-muted">{a.requester_name}</td>
                  <td>${a.amount.toLocaleString()}</td>
                  <td className="td-muted">{a.category}</td>
                  <td className="td-muted">{new Date(a.created_at).toLocaleDateString()}</td>
                  <td>
                    <button className="btn btn-primary btn-sm" onClick={() => openApprovalModal(a)}>
                      Review
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {modalOpen && selectedApproval && (
        <div className="modal-overlay">
          <div className="modal modal-lg" style={{ display: 'flex', flexDirection: 'column' }}>
            <div className="modal-header">
              <div>
                <div className="modal-title">{selectedApproval.title}</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                  {selectedApproval.requester_name} · ${selectedApproval.amount.toLocaleString()}
                </div>
              </div>
              <button className="modal-close" onClick={() => setModalOpen(false)}>✕</button>
            </div>

            <div className="modal-body" style={{ flex: 1, overflowY: 'auto' }}>
              <div className="detail-grid">
                <div className="detail-field">
                  <label>Category</label>
                  <p>{selectedApproval.category}</p>
                </div>
                <div className="detail-field">
                  <label>Amount</label>
                  <p>${selectedApproval.amount.toLocaleString()}</p>
                </div>
                <div className="detail-field">
                  <label>Requester</label>
                  <p>{selectedApproval.requester_name}</p>
                </div>
                <div className="detail-field">
                  <label>Submitted</label>
                  <p>{new Date(selectedApproval.created_at).toLocaleDateString()}</p>
                </div>
              </div>

              {selectedApproval.description && (
                <div style={{ marginBottom: 16 }}>
                  <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-secondary)', marginBottom: 4 }}>Description</div>
                  <p style={{ fontSize: 13 }}>{selectedApproval.description}</p>
                </div>
              )}

              {selectedApproval.attachment_path && (
                <div style={{ marginBottom: 16 }}>
                  <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-secondary)', marginBottom: 8 }}>Document</div>
                  <div ref={pdfEditorContainerRef} style={{ minHeight: 600, background: 'var(--bg)', borderRadius: 6 }} />
                </div>
              )}

              {/* Notes */}
              <div className="inline-panel">
                <div className="inline-panel-title">Notes</div>
                <textarea
                  className="form-textarea"
                  rows="3"
                  placeholder="Add notes about your decision (required for rejection)…"
                  value={approvalNotes}
                  onChange={e => setApprovalNotes(e.target.value)}
                />
              </div>

              {/* Forward to next approver */}
              {showNextApproverSelection && (
                <div className="inline-panel">
                  <div className="inline-panel-title">Forward to Next Approver</div>
                  <label className="approver-option">
                    <input
                      type="radio" name="nextApprover" value=""
                      checked={selectedNextApprover === ''}
                      onChange={e => setSelectedNextApprover(e.target.value)}
                    />
                    <span style={{ fontWeight: 500, color: 'var(--success)' }}>
                      Complete — no further approval needed
                    </span>
                  </label>
                  {Object.entries(approverGroups).map(([role, approvers]) => (
                    <div key={role}>
                      <div className="approver-group-label">{roleName(role)}</div>
                      {approvers.map(a => (
                        <label className="approver-option" key={a.id}>
                          <input
                            type="radio" name="nextApprover" value={a.id}
                            checked={selectedNextApprover === a.id.toString()}
                            onChange={e => setSelectedNextApprover(e.target.value)}
                          />
                          {a.name}
                        </label>
                      ))}
                    </div>
                  ))}
                  <div className="panel-actions">
                    <button className="btn btn-success" onClick={confirmApproval} disabled={actionLoading}>
                      {actionLoading ? 'Processing…' : 'Confirm Approval'}
                    </button>
                    <button className="btn btn-secondary" onClick={() => setShowNextApproverSelection(false)} disabled={actionLoading}>
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Reject confirmation */}
              {showRejectionDialog && (
                <div className="inline-panel inline-panel-danger">
                  <div className="inline-panel-title">Confirm Rejection</div>
                  <div className="inline-panel-text">
                    This request will be rejected and the submitter will be notified with your notes.
                    Notes are required before rejecting.
                  </div>
                  <div className="panel-actions">
                    <button
                      className="btn btn-danger"
                      onClick={confirmRejection}
                      disabled={actionLoading || !approvalNotes.trim()}
                    >
                      {actionLoading ? 'Processing…' : 'Confirm Rejection'}
                    </button>
                    <button className="btn btn-secondary" onClick={cancelRejection} disabled={actionLoading}>
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setModalOpen(false)}>
                Cancel
              </button>
              <button
                className="btn btn-danger"
                onClick={handleRejectClick}
                disabled={actionLoading || showNextApproverSelection || showRejectionDialog}
              >
                Reject
              </button>
              <button
                className="btn btn-success"
                onClick={handleApproveClick}
                disabled={actionLoading || showNextApproverSelection || showRejectionDialog}
              >
                {actionLoading ? 'Processing…' : 'Approve'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MyApprovals;
