export const environmentField = ['environment','Environment']
export const recordFields = {
  'smp-lookups': {
    data:'lookups', status:'result', filters:['participant','tenant','scheme','result','endpointStatus','error'],
    columns:[['id','Lookup ID'],['participant','Participant ID'],['scheme','Scheme'],['tenant','Tenant'],['entity','Legal entity'],environmentField,['at','Looked up'],['result','Result'],['error','Error category'],['metadata','Metadata reference'],['documents','Document types'],['processes','Processes'],['endpointStatus','Endpoint status']],
    sections:[
      ['Lookup',['id','participant','scheme','at','result','error','safeDetails']],
      ['Service metadata',['metadata','participant','documents','processes','endpoint','endpointStatus','transportProfile','source','at']],
    ],
  },
  'peppol-catalogue': {
    data:'catalogue',status:'status',filters:['name','documentId','processId','status','participant','source'],
    columns:[['name','Document type'],['documentId','Document type ID'],['processName','Process'],['processId','Process identifier'],environmentField,['source','Source'],['status','Support status'],['at','Last observed']],
    sections:[['Catalogue entry',['name','documentId','processName','processId','participant','source','status','at','metadata']]],
  },
  'access-points': {
    data:'accessPoints',status:'status',filters:['name','status'],
    columns:[['name','Access Point'],['provider','Provider reference'],environmentField,['status','Connection'],['checked','Last health check'],['lastSuccess','Last successful communication'],['participants','Active participants'],['failureCount','Recent transport failures'],['certificateStatus','Certificate status']],
    sections:[['General information',['name','provider','configuration','status']],['Health',['status','checked','lastSuccess','lastFailure','error','safeDetails']]],
  },
  'as4-messages': {
    data:'messages',status:'as4',filters:['transport','message','correlation','sender','receiver','accessPoint','as4','mdn','error'],
    columns:[['message','Message ID'],['transport','Transport ID'],['correlation','Correlation ID'],['sender','Sender participant'],['receiver','Receiver participant'],['documentId','Document type ID'],['processId','Process ID'],['accessPoint','Access Point'],environmentField,['as4','AS4 submission'],['at','Submitted'],['mdn','MDN / Receipt'],['receiptAt','Receipt time'],['error','Error category']],
    sections:[['Message',['message','transport','correlation','created']],['Sender, receiver & document',['sender','receiver','scheme','entity','documentId','processId','invoice']],
      ['Submission evidence',['accessPoint','endpoint','at','as4','request','response','error','safeDetails']],['MDN / Receipt evidence',['mdn','mdnReference','receiptAt','evidence']]],
  },
  certificates: {
    data:'certificates',status:'status',filters:['accessPoint','participant','status','owner'],
    columns:[['reference','Certificate reference'],['serial','Serial number'],['issuer','Issuer'],['participant','Participant'],['accessPoint','Access Point'],environmentField,['status','Status'],['validFrom','Valid from'],['expiry','Expiry date'],['days','Days until expiry'],['owner','Renewal owner'],['checked','Last checked']],
    sections:[['Certificate',['reference','serial','issuer','participant','accessPoint','validFrom','expiry','status','days','owner','checked']]],
  },
  'routing-failures': {
    data:'failures',status:'eligibility',filters:['stage','error','eligibility','sender','receiver'],
    columns:[['id','Failure ID'],['transaction','Original transaction'],['transport','Original transport ID'],['sender','Sender participant'],['receiver','Receiver participant'],['documentId','Document type ID'],['processId','Process ID'],environmentField,['stage','Failure stage'],['error','Error category'],['safeDetails','Safe error detail'],['eligibility','Retry eligibility'],['at','Last attempt']],
    sections:[['Routing failure',['id','transaction','transport','sender','receiver','documentId','processId','stage','error','safeDetails','eligibility','at']]],
  },
}
export const fieldNames = {
  at:'Timestamp', checked:'Last checked', safeDetails:'Safe detail', participant:'Participant ID', tenant:'Tenant', entity:'Legal entity',
  error:'Error category', endpoint:'Endpoint reference / URL', transportProfile:'Transport profile', source:'Source', status:'Status',
  participantReference:'Participant reference', metadata:'Service metadata reference', documents:'Supported document types', processes:'Supported processes',
  configuration:'Configuration reference', lastFailure:'Last failure', created:'Created', invoice:'Invoice ID', scheme:'Scheme', request:'Submission request reference',
  response:'Transport response status', mdnReference:'MDN reference', evidence:'Evidence reference', receiptAt:'Receipt timestamp',
}
export const statusFields = new Set(['result','status','eligibility','as4','mdn','certificateStatus','endpointStatus'])
