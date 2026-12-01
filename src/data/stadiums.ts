import { StadiumData } from './types';

// 68 distinct stadiums distributed across the globe so every league country has authentic home venues
// and international/mixed tournaments span iconic locations worldwide.
export const STADIUMS: StadiumData[] = [
  // BRASIL (6)
  { id: 'br_maracana', name: 'Arena Carioca Imperial', city: 'Rio de Janeiro', country: 'BR', countryName: 'Brasil', continent: 'CONMEBOL', capacity: 78838, turfPattern: 'stripes_h', grassTint: '#2b7d31', seatPrimary: '#facc15', seatSecondary: '#1d4ed8', roofStyle: 'bowl', hasTrack: false, tiers: 3, adColor: '#16a34a', floodlightStyle: 'ring' },
  { id: 'br_morumbi', name: 'Estádio Bandeirantes', city: 'São Paulo', country: 'BR', countryName: 'Brasil', continent: 'CONMEBOL', capacity: 66795, turfPattern: 'checkered', grassTint: '#2d8234', seatPrimary: '#dc2626', seatSecondary: '#f8fafc', roofStyle: 'open', hasTrack: true, tiers: 3, adColor: '#dc2626', floodlightStyle: 'towers' },
  { id: 'br_mineirao', name: 'Arena das Gerais', city: 'Belo Horizonte', country: 'BR', countryName: 'Brasil', continent: 'CONMEBOL', capacity: 61846, turfPattern: 'stripes_v', grassTint: '#2f8536', seatPrimary: '#1e40af', seatSecondary: '#e2e8f0', roofStyle: 'bowl', hasTrack: false, tiers: 2, adColor: '#2563eb', floodlightStyle: 'ring' },
  { id: 'br_beira', name: 'Estádio Guaíba Sul', city: 'Porto Alegre', country: 'BR', countryName: 'Brasil', continent: 'CONMEBOL', capacity: 50842, turfPattern: 'stripes_h', grassTint: '#28772e', seatPrimary: '#b91c1c', seatSecondary: '#0ea5e9', roofStyle: 'full', hasTrack: false, tiers: 2, adColor: '#b91c1c', floodlightStyle: 'roof' },
  { id: 'br_fonte', name: 'Arena Salvador Sol', city: 'Salvador', country: 'BR', countryName: 'Brasil', continent: 'CONMEBOL', capacity: 47907, turfPattern: 'diagonal', grassTint: '#328a37', seatPrimary: '#2563eb', seatSecondary: '#f97316', roofStyle: 'full', hasTrack: false, tiers: 2, adColor: '#0284c7', floodlightStyle: 'roof' },
  { id: 'br_castelao', name: 'Estádio Jangada Norte', city: 'Fortaleza', country: 'BR', countryName: 'Brasil', continent: 'CONMEBOL', capacity: 63903, turfPattern: 'stripes_h', grassTint: '#348d39', seatPrimary: '#f59e0b', seatSecondary: '#166534', roofStyle: 'bowl', hasTrack: false, tiers: 2, adColor: '#ca8a04', floodlightStyle: 'ring' },

  // ARGENTINA (4)
  { id: 'ar_monumental', name: 'Estádio Rio da Prata', city: 'Buenos Aires', country: 'AR', countryName: 'Argentina', continent: 'CONMEBOL', capacity: 84567, turfPattern: 'stripes_h', grassTint: '#2c7e32', seatPrimary: '#dc2626', seatSecondary: '#f1f5f9', roofStyle: 'open', hasTrack: false, tiers: 3, adColor: '#dc2626', floodlightStyle: 'towers' },
  { id: 'ar_bombonera', name: 'Caldeirão do Porto', city: 'Buenos Aires', country: 'AR', countryName: 'Argentina', continent: 'CONMEBOL', capacity: 54000, turfPattern: 'stripes_v', grassTint: '#2a792f', seatPrimary: '#1d4ed8', seatSecondary: '#facc15', roofStyle: 'sides', hasTrack: false, tiers: 3, adColor: '#1d4ed8', floodlightStyle: 'towers' },
  { id: 'ar_cordoba', name: 'Estádio das Serras', city: 'Córdoba', country: 'AR', countryName: 'Argentina', continent: 'CONMEBOL', capacity: 57000, turfPattern: 'checkered', grassTint: '#2f8235', seatPrimary: '#0ea5e9', seatSecondary: '#ffffff', roofStyle: 'sides', hasTrack: true, tiers: 2, adColor: '#0284c7', floodlightStyle: 'towers' },
  { id: 'ar_rosario', name: 'Estádio Paraná Sul', city: 'Rosário', country: 'AR', countryName: 'Argentina', continent: 'CONMEBOL', capacity: 41654, turfPattern: 'stripes_h', grassTint: '#2d8033', seatPrimary: '#eab308', seatSecondary: '#1e3a8a', roofStyle: 'open', hasTrack: false, tiers: 2, adColor: '#1e3a8a', floodlightStyle: 'towers' },

  // INGLATERRA (5)
  { id: 'en_wembley', name: 'Arco Real de Londres', city: 'Londres', country: 'EN', countryName: 'Inglaterra', continent: 'UEFA', capacity: 90000, turfPattern: 'checkered', grassTint: '#237a2b', seatPrimary: '#b91c1c', seatSecondary: '#f8fafc', roofStyle: 'full', hasTrack: false, tiers: 3, adColor: '#b91c1c', floodlightStyle: 'ring' },
  { id: 'en_trafford', name: 'Teatro do Norte', city: 'Manchester', country: 'EN', countryName: 'Inglaterra', continent: 'UEFA', capacity: 74310, turfPattern: 'stripes_h', grassTint: '#22752a', seatPrimary: '#dc2626', seatSecondary: '#111827', roofStyle: 'full', hasTrack: false, tiers: 3, adColor: '#dc2626', floodlightStyle: 'roof' },
  { id: 'en_mersey', name: 'Parque Mersey', city: 'Liverpool', country: 'EN', countryName: 'Inglaterra', continent: 'UEFA', capacity: 61276, turfPattern: 'stripes_v', grassTint: '#24792c', seatPrimary: '#991b1b', seatSecondary: '#f8fafc', roofStyle: 'full', hasTrack: false, tiers: 2, adColor: '#991b1b', floodlightStyle: 'roof' },
  { id: 'en_thames', name: 'Arena do Tâmisa', city: 'Londres', country: 'EN', countryName: 'Inglaterra', continent: 'UEFA', capacity: 62850, turfPattern: 'checkered', grassTint: '#267d2e', seatPrimary: '#1e3a8a', seatSecondary: '#e2e8f0', roofStyle: 'bowl', hasTrack: false, tiers: 3, adColor: '#1d4ed8', floodlightStyle: 'ring' },
  { id: 'en_tyne', name: 'Estádio Castelo Norte', city: 'Newcastle', country: 'EN', countryName: 'Inglaterra', continent: 'UEFA', capacity: 52305, turfPattern: 'stripes_h', grassTint: '#207228', seatPrimary: '#1f2937', seatSecondary: '#f8fafc', roofStyle: 'full', hasTrack: false, tiers: 2, adColor: '#374151', floodlightStyle: 'roof' },

  // ESPANHA (4)
  { id: 'es_castela', name: 'Coliseu de Castela', city: 'Madri', country: 'ES', countryName: 'Espanha', continent: 'UEFA', capacity: 81044, turfPattern: 'stripes_h', grassTint: '#2e8433', seatPrimary: '#1e3a8a', seatSecondary: '#f8fafc', roofStyle: 'full', hasTrack: false, tiers: 3, adColor: '#1d4ed8', floodlightStyle: 'roof' },
  { id: 'es_catalunha', name: 'Campo Mediterrâneo', city: 'Barcelona', country: 'ES', countryName: 'Espanha', continent: 'UEFA', capacity: 99354, turfPattern: 'checkered', grassTint: '#2d8232', seatPrimary: '#1d4ed8', seatSecondary: '#991b1b', roofStyle: 'sides', hasTrack: false, tiers: 3, adColor: '#991b1b', floodlightStyle: 'towers' },
  { id: 'es_andaluz', name: 'Estádio Sol Andaluz', city: 'Sevilha', country: 'ES', countryName: 'Espanha', continent: 'UEFA', capacity: 60721, turfPattern: 'stripes_v', grassTint: '#338a37', seatPrimary: '#15803d', seatSecondary: '#f8fafc', roofStyle: 'sides', hasTrack: false, tiers: 2, adColor: '#16a34a', floodlightStyle: 'roof' },
  { id: 'es_bilbao', name: 'Catedral Basca', city: 'Bilbao', country: 'ES', countryName: 'Espanha', continent: 'UEFA', capacity: 53331, turfPattern: 'diagonal', grassTint: '#287a2e', seatPrimary: '#dc2626', seatSecondary: '#f8fafc', roofStyle: 'full', hasTrack: false, tiers: 2, adColor: '#dc2626', floodlightStyle: 'roof' },

  // ITÁLIA (4)
  { id: 'it_milano', name: 'Scala do Futebol', city: 'Milão', country: 'IT', countryName: 'Itália', continent: 'UEFA', capacity: 75817, turfPattern: 'stripes_h', grassTint: '#277a2f', seatPrimary: '#b91c1c', seatSecondary: '#1d4ed8', roofStyle: 'full', hasTrack: false, tiers: 3, adColor: '#1d4ed8', floodlightStyle: 'towers' },
  { id: 'it_roma', name: 'Estádio Imperial Romano', city: 'Roma', country: 'IT', countryName: 'Itália', continent: 'UEFA', capacity: 70634, turfPattern: 'checkered', grassTint: '#2c8133', seatPrimary: '#0ea5e9', seatSecondary: '#991b1b', roofStyle: 'bowl', hasTrack: true, tiers: 2, adColor: '#991b1b', floodlightStyle: 'ring' },
  { id: 'it_torino', name: 'Arena dos Alpes', city: 'Turim', country: 'IT', countryName: 'Itália', continent: 'UEFA', capacity: 41507, turfPattern: 'stripes_v', grassTint: '#26782d', seatPrimary: '#111827', seatSecondary: '#f8fafc', roofStyle: 'full', hasTrack: false, tiers: 2, adColor: '#1f2937', floodlightStyle: 'roof' },
  { id: 'it_napoli', name: 'Estádio Vesúvio', city: 'Nápoles', country: 'IT', countryName: 'Itália', continent: 'UEFA', capacity: 54726, turfPattern: 'stripes_h', grassTint: '#2f8435', seatPrimary: '#0284c7', seatSecondary: '#f8fafc', roofStyle: 'bowl', hasTrack: true, tiers: 2, adColor: '#0284c7', floodlightStyle: 'ring' },

  // ALEMANHA (4)
  { id: 'de_bavaria', name: 'Arena Luminosa Baviera', city: 'Munique', country: 'DE', countryName: 'Alemanha', continent: 'UEFA', capacity: 75024, turfPattern: 'checkered', grassTint: '#24792c', seatPrimary: '#dc2626', seatSecondary: '#e2e8f0', roofStyle: 'bowl', hasTrack: false, tiers: 3, adColor: '#dc2626', floodlightStyle: 'ring' },
  { id: 'de_ruhr', name: 'Muralha do Vale Ruhr', city: 'Dortmund', country: 'DE', countryName: 'Alemanha', continent: 'UEFA', capacity: 81365, turfPattern: 'stripes_h', grassTint: '#257b2d', seatPrimary: '#facc15', seatSecondary: '#111827', roofStyle: 'full', hasTrack: false, tiers: 3, adColor: '#eab308', floodlightStyle: 'roof' },
  { id: 'de_berlim', name: 'Estádio Portão de Berlim', city: 'Berlim', country: 'DE', countryName: 'Alemanha', continent: 'UEFA', capacity: 74475, turfPattern: 'stripes_v', grassTint: '#287d30', seatPrimary: '#2563eb', seatSecondary: '#f8fafc', roofStyle: 'bowl', hasTrack: true, tiers: 2, adColor: '#1d4ed8', floodlightStyle: 'ring' },
  { id: 'de_hamburgo', name: 'Arena do Elba', city: 'Hamburgo', country: 'DE', countryName: 'Alemanha', continent: 'UEFA', capacity: 57000, turfPattern: 'diagonal', grassTint: '#227529', seatPrimary: '#1d4ed8', seatSecondary: '#e2e8f0', roofStyle: 'full', hasTrack: false, tiers: 2, adColor: '#1e40af', floodlightStyle: 'roof' },

  // FRANÇA (4)
  { id: 'fr_paris', name: 'Parque dos Príncipes Sul', city: 'Paris', country: 'FR', countryName: 'França', continent: 'UEFA', capacity: 48583, turfPattern: 'stripes_h', grassTint: '#267c2e', seatPrimary: '#1e3a8a', seatSecondary: '#dc2626', roofStyle: 'bowl', hasTrack: false, tiers: 2, adColor: '#1e3a8a', floodlightStyle: 'ring' },
  { id: 'fr_saintdenis', name: 'Estádio Nacional Hexagone', city: 'Saint-Denis', country: 'FR', countryName: 'França', continent: 'UEFA', capacity: 80698, turfPattern: 'checkered', grassTint: '#287e30', seatPrimary: '#2563eb', seatSecondary: '#f8fafc', roofStyle: 'bowl', hasTrack: true, tiers: 3, adColor: '#2563eb', floodlightStyle: 'ring' },
  { id: 'fr_marselha', name: 'Velódromo do Porto', city: 'Marselha', country: 'FR', countryName: 'França', continent: 'UEFA', capacity: 67394, turfPattern: 'stripes_v', grassTint: '#2d8434', seatPrimary: '#0ea5e9', seatSecondary: '#f8fafc', roofStyle: 'full', hasTrack: false, tiers: 3, adColor: '#0284c7', floodlightStyle: 'roof' },
  { id: 'fr_lyon', name: 'Arena Luzes do Ródano', city: 'Lyon', country: 'FR', countryName: 'França', continent: 'UEFA', capacity: 59186, turfPattern: 'stripes_h', grassTint: '#297f31', seatPrimary: '#dc2626', seatSecondary: '#1d4ed8', roofStyle: 'full', hasTrack: false, tiers: 3, adColor: '#b91c1c', floodlightStyle: 'roof' },

  // HOLANDA (2)
  { id: 'nl_amsterda', name: 'Arena dos Canais', city: 'Amsterdã', country: 'NL', countryName: 'Holanda', continent: 'UEFA', capacity: 55865, turfPattern: 'checkered', grassTint: '#257b2d', seatPrimary: '#dc2626', seatSecondary: '#f97316', roofStyle: 'full', hasTrack: false, tiers: 2, adColor: '#ea580c', floodlightStyle: 'roof' },
  { id: 'nl_roterda', name: 'Caldeirão do Reno', city: 'Roterdã', country: 'NL', countryName: 'Holanda', continent: 'UEFA', capacity: 51117, turfPattern: 'stripes_h', grassTint: '#23772a', seatPrimary: '#b91c1c', seatSecondary: '#111827', roofStyle: 'bowl', hasTrack: false, tiers: 2, adColor: '#dc2626', floodlightStyle: 'towers' },

  // PORTUGAL (3)
  { id: 'pt_lisboa', name: 'Estádio da Luz Atlântica', city: 'Lisboa', country: 'PT', countryName: 'Portugal', continent: 'UEFA', capacity: 64642, turfPattern: 'stripes_h', grassTint: '#2b8032', seatPrimary: '#dc2626', seatSecondary: '#f8fafc', roofStyle: 'bowl', hasTrack: false, tiers: 3, adColor: '#dc2626', floodlightStyle: 'ring' },
  { id: 'pt_porto', name: 'Arena do Dragão Dourado', city: 'Porto', country: 'PT', countryName: 'Portugal', continent: 'UEFA', capacity: 50033, turfPattern: 'stripes_v', grassTint: '#287c2f', seatPrimary: '#1d4ed8', seatSecondary: '#f8fafc', roofStyle: 'full', hasTrack: false, tiers: 2, adColor: '#1d4ed8', floodlightStyle: 'roof' },
  { id: 'pt_alvalade', name: 'Estádio Verde Leão', city: 'Lisboa', country: 'PT', countryName: 'Portugal', continent: 'UEFA', capacity: 50095, turfPattern: 'checkered', grassTint: '#2c8233', seatPrimary: '#16a34a', seatSecondary: '#facc15', roofStyle: 'full', hasTrack: false, tiers: 2, adColor: '#16a34a', floodlightStyle: 'roof' },

  // BÉLGICA (2)
  { id: 'be_bruxelas', name: 'Estádio Coroa Real', city: 'Bruxelas', country: 'BE', countryName: 'Bélgica', continent: 'UEFA', capacity: 50093, turfPattern: 'stripes_h', grassTint: '#24782c', seatPrimary: '#dc2626', seatSecondary: '#facc15', roofStyle: 'sides', hasTrack: true, tiers: 2, adColor: '#b91c1c', floodlightStyle: 'towers' },
  { id: 'be_bruges', name: 'Arena Flandres', city: 'Bruges', country: 'BE', countryName: 'Bélgica', continent: 'UEFA', capacity: 29062, turfPattern: 'stripes_v', grassTint: '#23762a', seatPrimary: '#1e40af', seatSecondary: '#111827', roofStyle: 'full', hasTrack: false, tiers: 2, adColor: '#1e40af', floodlightStyle: 'roof' },

  // ESCÓCIA (2)
  { id: 'sc_glasgow_g', name: 'Parque Trevo Verde', city: 'Glasgow', country: 'SC', countryName: 'Escócia', continent: 'UEFA', capacity: 60411, turfPattern: 'stripes_h', grassTint: '#1f7027', seatPrimary: '#15803d', seatSecondary: '#f8fafc', roofStyle: 'full', hasTrack: false, tiers: 2, adColor: '#15803d', floodlightStyle: 'roof' },
  { id: 'sc_glasgow_b', name: 'Fortaleza Clyde', city: 'Glasgow', country: 'SC', countryName: 'Escócia', continent: 'UEFA', capacity: 50817, turfPattern: 'checkered', grassTint: '#207228', seatPrimary: '#1d4ed8', seatSecondary: '#dc2626', roofStyle: 'full', hasTrack: false, tiers: 2, adColor: '#1d4ed8', floodlightStyle: 'roof' },

  // SUÍÇA (2)
  { id: 'ch_basileia', name: 'Parque São Tiago', city: 'Basileia', country: 'CH', countryName: 'Suíça', continent: 'UEFA', capacity: 38512, turfPattern: 'stripes_h', grassTint: '#257b2d', seatPrimary: '#dc2626', seatSecondary: '#1d4ed8', roofStyle: 'full', hasTrack: false, tiers: 2, adColor: '#dc2626', floodlightStyle: 'roof' },
  { id: 'ch_berna', name: 'Arena Helvétia', city: 'Berna', country: 'CH', countryName: 'Suíça', continent: 'UEFA', capacity: 31500, turfPattern: 'stripes_v', grassTint: '#267c2e', seatPrimary: '#facc15', seatSecondary: '#111827', roofStyle: 'full', hasTrack: false, tiers: 2, adColor: '#eab308', floodlightStyle: 'roof' },

  // DINAMARCA (2)
  { id: 'dk_copenhague', name: 'Parque Nórdico', city: 'Copenhague', country: 'DK', countryName: 'Dinamarca', continent: 'UEFA', capacity: 38065, turfPattern: 'stripes_h', grassTint: '#227429', seatPrimary: '#f8fafc', seatSecondary: '#1d4ed8', roofStyle: 'full', hasTrack: false, tiers: 2, adColor: '#dc2626', floodlightStyle: 'roof' },
  { id: 'dk_brondby', name: 'Estádio Jutlândia', city: 'Aarhus', country: 'DK', countryName: 'Dinamarca', continent: 'UEFA', capacity: 28000, turfPattern: 'checkered', grassTint: '#23762a', seatPrimary: '#facc15', seatSecondary: '#1e3a8a', roofStyle: 'full', hasTrack: false, tiers: 2, adColor: '#1e3a8a', floodlightStyle: 'roof' },

  // RÚSSIA (2)
  { id: 'ru_moscou', name: 'Arena Estrela Moscou', city: 'Moscou', country: 'RU', countryName: 'Rússia', continent: 'UEFA', capacity: 81000, turfPattern: 'stripes_h', grassTint: '#24772b', seatPrimary: '#991b1b', seatSecondary: '#eab308', roofStyle: 'bowl', hasTrack: false, tiers: 3, adColor: '#991b1b', floodlightStyle: 'ring' },
  { id: 'ru_spb', name: 'Arena Báltico Neva', city: 'São Petersburgo', country: 'RU', countryName: 'Rússia', continent: 'UEFA', capacity: 68134, turfPattern: 'checkered', grassTint: '#227429', seatPrimary: '#0284c7', seatSecondary: '#f8fafc', roofStyle: 'full', hasTrack: false, tiers: 3, adColor: '#0284c7', floodlightStyle: 'ring' },

  // TURQUIA (3)
  { id: 'tr_istambul_r', name: 'Arena Leões do Bósforo', city: 'Istambul', country: 'TR', countryName: 'Turquia', continent: 'UEFA', capacity: 52280, turfPattern: 'stripes_h', grassTint: '#2a7f31', seatPrimary: '#b91c1c', seatSecondary: '#facc15', roofStyle: 'full', hasTrack: false, tiers: 3, adColor: '#b91c1c', floodlightStyle: 'roof' },
  { id: 'tr_istambul_y', name: 'Estádio Anatólia Sul', city: 'Istambul', country: 'TR', countryName: 'Turquia', continent: 'UEFA', capacity: 47834, turfPattern: 'stripes_v', grassTint: '#2b8032', seatPrimary: '#1e3a8a', seatSecondary: '#facc15', roofStyle: 'full', hasTrack: false, tiers: 2, adColor: '#1e3a8a', floodlightStyle: 'roof' },
  { id: 'tr_ataturk', name: 'Olímpico da Eurásia', city: 'Istambul', country: 'TR', countryName: 'Turquia', continent: 'UEFA', capacity: 74753, turfPattern: 'diagonal', grassTint: '#297e30', seatPrimary: '#dc2626', seatSecondary: '#f8fafc', roofStyle: 'sides', hasTrack: true, tiers: 2, adColor: '#dc2626', floodlightStyle: 'towers' },

  // MÉXICO (3)
  { id: 'mx_azteca', name: 'Colosso Azteca', city: 'Cidade do México', country: 'MX', countryName: 'México', continent: 'CONCACAF', capacity: 87523, turfPattern: 'stripes_h', grassTint: '#2f8535', seatPrimary: '#eab308', seatSecondary: '#166534', roofStyle: 'bowl', hasTrack: false, tiers: 3, adColor: '#15803d', floodlightStyle: 'towers' },
  { id: 'mx_monterrey', name: 'Arena Serra Madre', city: 'Monterrey', country: 'MX', countryName: 'México', continent: 'CONCACAF', capacity: 53500, turfPattern: 'checkered', grassTint: '#318737', seatPrimary: '#1e3a8a', seatSecondary: '#f8fafc', roofStyle: 'full', hasTrack: false, tiers: 2, adColor: '#1d4ed8', floodlightStyle: 'ring' },
  { id: 'mx_guadalajara', name: 'Estádio Jalisco Sol', city: 'Guadalajara', country: 'MX', countryName: 'México', continent: 'CONCACAF', capacity: 49850, turfPattern: 'stripes_v', grassTint: '#308636', seatPrimary: '#dc2626', seatSecondary: '#f8fafc', roofStyle: 'bowl', hasTrack: false, tiers: 2, adColor: '#dc2626', floodlightStyle: 'ring' },

  // COLÔMBIA (2)
  { id: 'co_medellin', name: 'Estádio Vale das Flores', city: 'Medellín', country: 'CO', countryName: 'Colômbia', continent: 'CONMEBOL', capacity: 44826, turfPattern: 'stripes_h', grassTint: '#328937', seatPrimary: '#16a34a', seatSecondary: '#dc2626', roofStyle: 'sides', hasTrack: true, tiers: 2, adColor: '#16a34a', floodlightStyle: 'towers' },
  { id: 'co_bogota', name: 'Estádio Altiplano', city: 'Bogotá', country: 'CO', countryName: 'Colômbia', continent: 'CONMEBOL', capacity: 39512, turfPattern: 'stripes_v', grassTint: '#2d8233', seatPrimary: '#1d4ed8', seatSecondary: '#facc15', roofStyle: 'sides', hasTrack: false, tiers: 2, adColor: '#1d4ed8', floodlightStyle: 'towers' },

  // CHILE (2)
  { id: 'cl_santiago', name: 'Nacional dos Andes', city: 'Santiago', country: 'CL', countryName: 'Chile', continent: 'CONMEBOL', capacity: 48665, turfPattern: 'stripes_h', grassTint: '#2b8032', seatPrimary: '#dc2626', seatSecondary: '#1d4ed8', roofStyle: 'open', hasTrack: true, tiers: 2, adColor: '#dc2626', floodlightStyle: 'towers' },
  { id: 'cl_monumental', name: 'Estádio Cordilheira', city: 'Santiago', country: 'CL', countryName: 'Chile', continent: 'CONMEBOL', capacity: 43667, turfPattern: 'checkered', grassTint: '#2c8133', seatPrimary: '#111827', seatSecondary: '#f8fafc', roofStyle: 'sides', hasTrack: false, tiers: 2, adColor: '#374151', floodlightStyle: 'towers' },

  // JAPÃO (3)
  { id: 'jp_saitama', name: 'Arena Sol Nascente', city: 'Saitama', country: 'JP', countryName: 'Japão', continent: 'AFC', capacity: 63700, turfPattern: 'checkered', grassTint: '#267c2e', seatPrimary: '#dc2626', seatSecondary: '#f8fafc', roofStyle: 'sides', hasTrack: false, tiers: 2, adColor: '#dc2626', floodlightStyle: 'roof' },
  { id: 'jp_yokohama', name: 'Estádio Baía Yokohama', city: 'Yokohama', country: 'JP', countryName: 'Japão', continent: 'AFC', capacity: 72327, turfPattern: 'stripes_h', grassTint: '#277d2f', seatPrimary: '#1d4ed8', seatSecondary: '#38bdf8', roofStyle: 'bowl', hasTrack: true, tiers: 2, adColor: '#1d4ed8', floodlightStyle: 'ring' },
  { id: 'jp_osaka', name: 'Arena Kansai', city: 'Osaka', country: 'JP', countryName: 'Japão', continent: 'AFC', capacity: 39694, turfPattern: 'stripes_v', grassTint: '#287e30', seatPrimary: '#1e3a8a', seatSecondary: '#f43f5e', roofStyle: 'full', hasTrack: false, tiers: 2, adColor: '#1e3a8a', floodlightStyle: 'roof' },

  // ESTADOS UNIDOS (3)
  { id: 'us_newyork', name: 'Metrópole Arena Leste', city: 'Nova York', country: 'US', countryName: 'Estados Unidos', continent: 'CONCACAF', capacity: 82500, turfPattern: 'stripes_h', grassTint: '#287f30', seatPrimary: '#1e3a8a', seatSecondary: '#dc2626', roofStyle: 'bowl', hasTrack: false, tiers: 3, adColor: '#1e3a8a', floodlightStyle: 'ring' },
  { id: 'us_losangeles', name: 'Coliseu Pacífico', city: 'Los Angeles', country: 'US', countryName: 'Estados Unidos', continent: 'CONCACAF', capacity: 70240, turfPattern: 'checkered', grassTint: '#328937', seatPrimary: '#facc15', seatSecondary: '#111827', roofStyle: 'full', hasTrack: false, tiers: 3, adColor: '#ca8a04', floodlightStyle: 'ring' },
  { id: 'us_seattle', name: 'Estádio Esmeralda Norte', city: 'Seattle', country: 'US', countryName: 'Estados Unidos', continent: 'CONCACAF', capacity: 68740, turfPattern: 'stripes_v', grassTint: '#247a2c', seatPrimary: '#16a34a', seatSecondary: '#1d4ed8', roofStyle: 'sides', hasTrack: false, tiers: 3, adColor: '#16a34a', floodlightStyle: 'roof' },

  // CHINA (2)
  { id: 'cn_pequim', name: 'Ninho Imperial Pequim', city: 'Pequim', country: 'CN', countryName: 'China', continent: 'AFC', capacity: 80000, turfPattern: 'stripes_h', grassTint: '#297e31', seatPrimary: '#dc2626', seatSecondary: '#eab308', roofStyle: 'bowl', hasTrack: true, tiers: 3, adColor: '#dc2626', floodlightStyle: 'ring' },
  { id: 'cn_xangai', name: 'Arena Dragão Xangai', city: 'Xangai', country: 'CN', countryName: 'China', continent: 'AFC', capacity: 72000, turfPattern: 'checkered', grassTint: '#2a7f32', seatPrimary: '#b91c1c', seatSecondary: '#1d4ed8', roofStyle: 'full', hasTrack: false, tiers: 2, adColor: '#b91c1c', floodlightStyle: 'ring' },

  // TAILÂNDIA (2)
  { id: 'th_bangkok', name: 'Estádio Dourado Sião', city: 'Bangkok', country: 'TH', countryName: 'Tailândia', continent: 'AFC', capacity: 51552, turfPattern: 'stripes_h', grassTint: '#338a38', seatPrimary: '#1d4ed8', seatSecondary: '#dc2626', roofStyle: 'sides', hasTrack: true, tiers: 2, adColor: '#1d4ed8', floodlightStyle: 'towers' },
  { id: 'th_buriram', name: 'Castelo do Trovão', city: 'Buriram', country: 'TH', countryName: 'Tailândia', continent: 'AFC', capacity: 32600, turfPattern: 'stripes_v', grassTint: '#318836', seatPrimary: '#1e3a8a', seatSecondary: '#f8fafc', roofStyle: 'full', hasTrack: false, tiers: 2, adColor: '#1e3a8a', floodlightStyle: 'roof' },

  // ESTÁDIOS INTERNACIONAIS EXTRAS (Copa do Mundo / Continentais) (10) -> Total = 68 estádios!
  { id: 'uy_montevideu', name: 'Estádio Centenário Sul', city: 'Montevidéu', country: 'UY', countryName: 'Uruguai', continent: 'CONMEBOL', capacity: 60235, turfPattern: 'stripes_h', grassTint: '#2c8133', seatPrimary: '#38bdf8', seatSecondary: '#f8fafc', roofStyle: 'open', hasTrack: false, tiers: 2, adColor: '#0284c7', floodlightStyle: 'towers' },
  { id: 'kr_seul', name: 'Arena Han Seul', city: 'Seul', country: 'KR', countryName: 'Coreia do Sul', continent: 'AFC', capacity: 66704, turfPattern: 'checkered', grassTint: '#277c2f', seatPrimary: '#dc2626', seatSecondary: '#1d4ed8', roofStyle: 'full', hasTrack: false, tiers: 2, adColor: '#dc2626', floodlightStyle: 'roof' },
  { id: 'sa_riade', name: 'Arena Pérola do Deserto', city: 'Riade', country: 'SA', countryName: 'Arábia Saudita', continent: 'AFC', capacity: 68752, turfPattern: 'rings', grassTint: '#348d39', seatPrimary: '#15803d', seatSecondary: '#f8fafc', roofStyle: 'bowl', hasTrack: true, tiers: 2, adColor: '#15803d', floodlightStyle: 'ring' },
  { id: 'qa_doha', name: 'Estádio Dourado Lusail', city: 'Doha', country: 'QA', countryName: 'Catar', continent: 'AFC', capacity: 88966, turfPattern: 'checkered', grassTint: '#338b38', seatPrimary: '#7f1d1d', seatSecondary: '#facc15', roofStyle: 'bowl', hasTrack: false, tiers: 3, adColor: '#991b1b', floodlightStyle: 'ring' },
  { id: 'ma_casablanca', name: 'Estádio Atlas Real', city: 'Casablanca', country: 'MA', countryName: 'Marrocos', continent: 'CAF', capacity: 67000, turfPattern: 'stripes_h', grassTint: '#328937', seatPrimary: '#b91c1c', seatSecondary: '#15803d', roofStyle: 'sides', hasTrack: true, tiers: 2, adColor: '#b91c1c', floodlightStyle: 'towers' },
  { id: 'za_joanesburgo', name: 'Calabash África Sul', city: 'Joanesburgo', country: 'ZA', countryName: 'África do Sul', continent: 'CAF', capacity: 94736, turfPattern: 'stripes_v', grassTint: '#308636', seatPrimary: '#ea580c', seatSecondary: '#facc15', roofStyle: 'bowl', hasTrack: false, tiers: 3, adColor: '#ea580c', floodlightStyle: 'ring' },
  { id: 'eg_cairo', name: 'Estádio das Pirâmides', city: 'Cairo', country: 'EG', countryName: 'Egito', continent: 'CAF', capacity: 75000, turfPattern: 'stripes_h', grassTint: '#348c38', seatPrimary: '#dc2626', seatSecondary: '#111827', roofStyle: 'open', hasTrack: true, tiers: 2, adColor: '#dc2626', floodlightStyle: 'towers' },
  { id: 'au_sidney', name: 'Arena Porto Pacífico', city: 'Sydney', country: 'AU', countryName: 'Austrália', continent: 'AFC', capacity: 82000, turfPattern: 'diagonal', grassTint: '#2b8032', seatPrimary: '#facc15', seatSecondary: '#166534', roofStyle: 'sides', hasTrack: false, tiers: 3, adColor: '#166534', floodlightStyle: 'roof' },
  { id: 'ca_toronto', name: 'Estádio Folha Norte', city: 'Toronto', country: 'CA', countryName: 'Canadá', continent: 'CONCACAF', capacity: 45500, turfPattern: 'stripes_h', grassTint: '#24792c', seatPrimary: '#dc2626', seatSecondary: '#f8fafc', roofStyle: 'sides', hasTrack: false, tiers: 2, adColor: '#dc2626', floodlightStyle: 'roof' },
  { id: 'gr_atenas', name: 'Estádio Acrópole Olímpica', city: 'Atenas', country: 'GR', countryName: 'Grécia', continent: 'UEFA', capacity: 69618, turfPattern: 'checkered', grassTint: '#2f8435', seatPrimary: '#0284c7', seatSecondary: '#f8fafc', roofStyle: 'sides', hasTrack: true, tiers: 2, adColor: '#0284c7', floodlightStyle: 'roof' },
];

export function getStadiumById(id: string): StadiumData {
  return STADIUMS.find((s) => s.id === id) ?? STADIUMS[0];
}

export function getStadiumsByCountry(countryCode: string): StadiumData[] {
  const exact = STADIUMS.filter((s) => s.country === countryCode);
  return exact.length > 0 ? exact : [STADIUMS[0]];
}
