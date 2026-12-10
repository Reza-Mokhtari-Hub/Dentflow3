const withParams = (base: string, width: number, quality = 80) =>
  `${base}?w=${width}&q=${quality}&auto=format&fit=crop`;

export const CLINIC_IMAGES = {
  heroOffice: withParams("https://images.unsplash.com/photo-1629909613654-28e377c37b09", 1600, 80),
  waitingRoom: withParams("https://images.unsplash.com/photo-1762625570087-6d98fca29531", 1200, 80),
  consultation: withParams("https://images.unsplash.com/photo-1777331903190-341a3dd0441b", 1200, 80),
  dentalExam: withParams("https://images.unsplash.com/photo-1606811971618-4486d14f3f99", 800, 75),
  teamAtWork: withParams("https://images.unsplash.com/photo-1588776814546-daab30f310ce", 1200, 80),
  digitalDiagnosis: withParams("https://images.unsplash.com/photo-1588776814546-1ffcf47267a5", 800, 75),
  implantService: withParams("https://images.unsplash.com/photo-1771442873035-474765b40ac6", 800, 75),
  implantModel: withParams("https://images.unsplash.com/photo-1593022356769-11f762e25ed9", 800, 75),
  implantDemo: withParams("https://images.unsplash.com/photo-1777445826358-f95518f49b44", 800, 75),
  smileWhite: withParams("https://images.unsplash.com/photo-1677026010083-78ec7f1b84ed", 800, 75),
  smileComposite: withParams("https://images.unsplash.com/photo-1654373535457-383a0a4d00f9", 800, 75),
  smilingWoman: withParams("https://images.unsplash.com/photo-1489278353717-f64c6ee8a4d2", 1600, 80),
  clearAligner: withParams("https://images.unsplash.com/photo-1609840114035-3c981b782dfe", 800, 75),
  alignerCase: withParams("https://images.unsplash.com/photo-1564420228450-d9a5bc8d6565", 800, 75),
  metalBracesModel: withParams("https://images.unsplash.com/photo-1777446899714-c26de766dffd", 800, 75),
  bracesCloseup: withParams("https://images.unsplash.com/photo-1598256989809-394fa4f6cd26", 800, 75),
  childBrushing: withParams("https://images.unsplash.com/photo-1609840113564-ab4aba4956c4", 800, 75),
  dentalTools: withParams("https://images.unsplash.com/photo-1771442873038-dda05b6ca447", 800, 75),
  dentalMirror: withParams("https://images.unsplash.com/photo-1606811856475-5e6fcdc6e509", 800, 75),
  toothbrushesJar: withParams("https://images.unsplash.com/photo-1607613009820-a29f7bb81c04", 800, 75),
  toothbrushPaste: withParams("https://images.unsplash.com/photo-1676897288522-e8a081e71430", 800, 75),
  dentalChair: withParams("https://images.unsplash.com/photo-1598256989800-fe5f95da9787", 1200, 80),
  doctorPortrait: withParams("https://images.unsplash.com/photo-1758691463582-11aea602cd4a", 800, 75)
} as const;
