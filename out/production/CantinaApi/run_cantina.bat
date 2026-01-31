@echo off
SETLOCAL ENABLEDELAYEDEXPANSION

REM ----------------------
REM Pasta para os jars
REM ----------------------
IF NOT EXIST lib (
    mkdir lib
)

REM ----------------------
REM Baixar JARs
REM ----------------------
echo Baixando dependências...

REM Javalin
powershell -Command "Invoke-WebRequest 'https://repo1.maven.org/maven2/io/javalin/javalin/4.6.9/javalin-4.6.9.jar' -OutFile 'lib/javalin-4.6.9.jar'"

REM Jetty
powershell -Command "Invoke-WebRequest 'https://repo1.maven.org/maven2/org/eclipse/jetty/jetty-server/11.0.20/jetty-server-11.0.20.jar' -OutFile 'lib/jetty-server-11.0.20.jar'"
powershell -Command "Invoke-WebRequest 'https://repo1.maven.org/maven2/org/eclipse/jetty/jetty-servlet/11.0.20/jetty-servlet-11.0.20.jar' -OutFile 'lib/jetty-servlet-11.0.20.jar'"
powershell -Command "Invoke-WebRequest 'https://repo1.maven.org/maven2/org/eclipse/jetty/jetty-webapp/11.0.20/jetty-webapp-11.0.20.jar' -OutFile 'lib/jetty-webapp-11.0.20.jar'"
powershell -Command "Invoke-WebRequest 'https://repo1.maven.org/maven2/org/eclipse/jetty/jetty-websocket-server/11.0.20/jetty-websocket-server-11.0.20.jar' -OutFile 'lib/jetty-websocket-server-11.0.20.jar'"
powershell -Command "Invoke-WebRequest 'https://repo1.maven.org/maven2/org/eclipse/jetty/jetty-util/11.0.20/jetty-util-11.0.20.jar' -OutFile 'lib/jetty-util-11.0.20.jar'"
powershell -Command "Invoke-WebRequest 'https://repo1.maven.org/maven2/org/eclipse/jetty/jetty-io/11.0.20/jetty-io-11.0.20.jar' -OutFile 'lib/jetty-io-11.0.20.jar'"
powershell -Command "Invoke-WebRequest 'https://repo1.maven.org/maven2/org/eclipse/jetty/jetty-http/11.0.20/jetty-http-11.0.20.jar' -OutFile 'lib/jetty-http-11.0.20.jar'"
powershell -Command "Invoke-WebRequest 'https://repo1.maven.org/maven2/org/eclipse/jetty/jetty-security/11.0.20/jetty-security-11.0.20.jar' -OutFile 'lib/jetty-security-11.0.20.jar'"
powershell -Command "Invoke-WebRequest 'https://repo1.maven.org/maven2/org/eclipse/jetty/jetty-annotations/11.0.20/jetty-annotations-11.0.20.jar' -OutFile 'lib/jetty-annotations-11.0.20.jar'"

REM Jakarta Servlet
powershell -Command "Invoke-WebRequest 'https://repo1.maven.org/maven2/jakarta/servlet/jakarta.servlet-api/5.0.0/jakarta.servlet-api-5.0.0.jar' -OutFile 'lib/jakarta.servlet-api-5.0.0.jar'"

REM Jackson
powershell -Command "Invoke-WebRequest 'https://repo1.maven.org/maven2/com/fasterxml/jackson/core/jackson-databind/2.15.2/jackson-databind-2.15.2.jar' -OutFile 'lib/jackson-databind-2.15.2.jar'"
powershell -Command "Invoke-WebRequest 'https://repo1.maven.org/maven2/com/fasterxml/jackson/core/jackson-core/2.15.2/jackson-core-2.15.2.jar' -OutFile 'lib/jackson-core-2.15.2.jar'"
powershell -Command "Invoke-WebRequest 'https://repo1.maven.org/maven2/com/fasterxml/jackson/core/jackson-annotations/2.15.2/jackson-annotations-2.15.2.jar' -OutFile 'lib/jackson-annotations-2.15.2.jar'"

REM H2
powershell -Command "Invoke-WebRequest 'https://repo1.maven.org/maven2/com/h2database/h2/2.2.224/h2-2.2.224.jar' -OutFile 'lib/h2-2.2.224.jar'"

REM BCrypt
powershell -Command "Invoke-WebRequest 'https://repo1.maven.org/maven2/org/mindrot/jbcrypt/0.4/jbcrypt-0.4.jar' -OutFile 'lib/jbcrypt-0.4.jar'"

echo Dependências baixadas!

REM ----------------------
REM Compilar
REM ----------------------
echo Compilando CantinaApi.java...
javac -cp ".;lib/*" CantinaApi.java

IF %ERRORLEVEL% NEQ 0 (
    echo Erro na compilacao.
    pause
    exit /b 1
)

REM ----------------------
REM Rodar
REM ----------------------
echo Rodando Cantina API...
java -cp ".;lib/*" CantinaApi

pause
