%% Save this as src/example.erl. Then run `rebar3 shell`, and start it there
%% with `example:start().`
-module(example).
-export([start/0, do/1]).

start() ->
    {ok, _} = application:ensure_all_started([permitio, inets]),
    %% The client reads the API key from PERMIT_API_KEY.
    {ok, _} = permitio:start_link(#{
        name => my_permit,
        pdp_url => ~"http://localhost:7766"
    }),
    {ok, _} = inets:start(httpd, [
        {bind_address, {127, 0, 0, 1}},
        {port, 4000},
        {server_name, "localhost"},
        {server_root, "."},
        {document_root, "."},
        {modules, [?MODULE]}
    ]),
    io:format("Listening on http://localhost:4000~n").

%% The web server calls this for each request.
do(_Request) ->
    User = ~"{{USER_ID}}",
    {Status, Result} =
        case permitio:check(my_permit, User, ~"{{ACTIONS}}", ~"{{RESOURCES}}") of
            {ok, true} ->
                {200, ~"{{USER_NAME}} is PERMITTED to {{ACTIONS}} {{RESOURCES}}!"};
            {ok, false} ->
                {403, ~"{{USER_NAME}} is NOT PERMITTED to {{ACTIONS}} {{RESOURCES}}!"};
            {error, #{message := Message}} ->
                %% There is no decision, so nobody gets access.
                logger:error("~ts", [Message]),
                {500, ~"The permission check failed."}
        end,
    Body = json:encode(#{result => Result}),
    Headers = [
        {code, Status},
        {content_type, "application/json"},
        {content_length, integer_to_list(iolist_size(Body))}
    ],
    {proceed, [{response, {response, Headers, [Body]}}]}.
