export const profiles = {
  mobile: [
    {name:'Standard', width:390, height:844},
    {name:'Compact', width:360, height:740},
    {name:'Tablet', width:768, height:1024}
  ],
  load: [
    {name:'Standard', requests:20, workers:2},
    {name:'Quick', requests:5, workers:1},
    {name:'Burst', requests:40, workers:4}
  ]
};

profiles.admin = profiles.mobile;
profiles.delivery = profiles.mobile;
