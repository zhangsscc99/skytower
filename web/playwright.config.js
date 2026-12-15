module.exports = {
  testDir:'./e2e',
  workers:1,
  timeout:65000,
  webServer:{command:'python -m http.server 4310 --bind 127.0.0.1',port:4310,reuseExistingServer:true},
  outputDir:'/tmp/skytower-web4-results',
  use:{
    baseURL:'http:'+'//127.0.0.1:4310',
    viewport:{width:390,height:844},
    deviceScaleFactor:3,hasTouch:true,isMobile:true
  }
}
