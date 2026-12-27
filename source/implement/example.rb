require 'permit-sdk'
require 'json'
require 'webrick'

permit = Permit::Client.new(
  api_key: ENV.fetch('PERMIT_API_KEY'),
  pdp_url: 'http://localhost:7766'
)

server = WEBrick::HTTPServer.new(BindAddress: '127.0.0.1', Port: 4000)

server.mount_proc '/' do |_, res|
  res['Content-Type'] = 'application/json'

  # A check that fails raises an error, and the app answers 500.
  if permit.check('{{USER_ID}}', '{{ACTIONS}}', '{{RESOURCES}}')
    res.status = 200
    result = '{{FIRST_NAME}} {{LAST_NAME}} is PERMITTED to {{ACTIONS}} {{RESOURCES}}!'
  else
    res.status = 403
    result = '{{FIRST_NAME}} {{LAST_NAME}} is NOT PERMITTED to {{ACTIONS}} {{RESOURCES}}!'
  end
  res.body = JSON.generate(result: result)
end

trap('INT') { server.shutdown }
server.start
