// Test only. Compare inside Chrome so no decoded credential goes into test output.
window.checkMemberQR = () => {
 const host = document.getElementById('qrcode');
 const canvas = host.querySelector('canvas');
 if (!canvas || host.hasAttribute('title')) return false;
 const {width, height} = canvas;
 const pixels = canvas.getContext('2d').getImageData(0, 0, width, height);
 const expected = new URLSearchParams(location.hash.slice(1)).get('token');
 return !!expected && jsQR(pixels.data, width, height)?.data === expected;
};
