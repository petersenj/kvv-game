import gt6 from './vehicles/gt6-70d-n.js'
import gt8 from './vehicles/gt8-70d-n.js'
import local from './vehicles/net-2012.js'
import regional from './vehicles/et-2010.js'
import dual from './vehicles/gt8-100c-2s.js'

export default {
  default: 'local',
  types: {
    short: gt6,
    long: gt8,
    local,
    regional,
    dual,
  },
  coupledLines: ['1', 'S1', 'S11', 'S2', 'S5', 'ET2010']
}
