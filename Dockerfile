# Використовуємо офіційний образ Node.js (версія 18 або новіша)
FROM node:18

# Встановлюємо робочу директорію всередині контейнера
WORKDIR /usr/src/app

# Копіюємо package.json та встановлюємо залежності
COPY package*.json ./
RUN npm install

# Копіюємо весь код програми всередину контейнера
COPY . .

# Створюємо папку для кешу всередині контейнера
RUN mkdir -p ./docker_cache

# Відкриваємо порт 3000
EXPOSE 3000

CMD ["node", "main.js", "--host", "0.0.0.0", "--port", "3000", "--cache", "./docker_cache"]